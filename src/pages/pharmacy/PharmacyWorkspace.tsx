import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Activity, ArrowRight, Banknote, Boxes, CalendarClock, Check, CircleDollarSign, ClipboardList, CreditCard, FilePlus2, Package, Pill, ReceiptText, Search, UserRound, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import {
  getInventorySnapshot,
  submitInventoryIssueReport,
  submitInventoryRestockRequest,
} from '../../api/inventory.ts'
import {
  type DispensingHandoff,
  type PharmacyBatch,
  type PharmacyInventoryReport,
  type RestockRequest,
} from '../../storage/pharmacyInventory.ts'
import type { SaleRecord } from '../sales/salesStorage.ts'
import { listSales } from '../../api/sales.ts'
import { getCatalogSnapshot } from '../../api/catalog.ts'
import {
  createDispensingHandoff,
  createPrescription,
  listDispensingHandoffs,
  listPrescriptions,
  updatePrescriptionStatus,
} from '../../api/pharmacy.ts'
import { formatETB } from '../../utils/currency.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { calendarDaysBetween, dateKeyInTimeZone, formatDateOnly, formatTimestamp } from '../../utils/dateTime.ts'
import './PharmacyWorkspace.css'

type PrescriptionStatus = 'Pending' | 'Under review' | 'Verified' | 'Ready for payment' | 'Dispensed' | 'Rejected'
type PharmacyView = 'Dashboard' | 'Prescriptions' | 'Dispensing' | 'Customers'
type PharmacyForm = 'dispense' | 'report' | 'restock' | null

interface PrescriptionRecord {
  id: string
  reference: string
  branchId: string
  patient: string
  prescriber: string
  prescriptionDate: string | null
  additionalNotes: string
  imagePath: string | null
  medicine: string
  instructions: string
  receivedAt: string
  status: PrescriptionStatus
  dispensingStatus: 'Not dispensed' | 'Partially dispensed' | 'Fully dispensed'
  verifiedBy: string | null
  verifiedAt: string | null
  items: Array<{
    id: string
    medicine: string
    strength: string
    dosage: string
    instructions: string
    quantityPrescribed: number
    quantityDispensed: number
    additionalNotes: string
  }>
}

function formatReceivedAt(value: string, timeZone: string) {
  return formatTimestamp(value, timeZone)
}

function PharmacyWorkspace({ view, onNavigateHome, onNavigate }: { view: PharmacyView; onNavigateHome: () => void; onNavigate: (item: string) => void }) {
  const { user, branchName } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const branchId = user?.branchId ?? ''
  const [todayTimestamp] = useState(() => Date.now())
  const todayIso = dateKeyInTimeZone(todayTimestamp, timeZone)
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([])
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [handoffs, setHandoffs] = useState<DispensingHandoff[]>([])
  const [reports, setReports] = useState<PharmacyInventoryReport[]>([])
  const [restockRequests, setRestockRequests] = useState<RestockRequest[]>([])
  const [medicineNames, setMedicineNames] = useState<string[]>([])
  const [reorderLevels, setReorderLevels] = useState<Record<string, number>>({})
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [query, setQuery] = useState('')
  const [showNewForm, setShowNewForm] = useState(false)
  const [patient, setPatient] = useState('')
  const [prescriber, setPrescriber] = useState('')
  const [medicine, setMedicine] = useState('')
  const [instructions, setInstructions] = useState('')
  const [prescriptionDate, setPrescriptionDate] = useState('')
  const [additionalNotes, setAdditionalNotes] = useState('')
  const [imagePath, setImagePath] = useState('')
  const [strength, setStrength] = useState('')
  const [dosage, setDosage] = useState('')
  const [quantityPrescribed, setQuantityPrescribed] = useState('1')
  const [prescriptionItems, setPrescriptionItems] = useState<Array<{
    medicine: string
    strength: string
    dosage: string
    instructions: string
    quantityPrescribed: number
    additionalNotes: string
  }>>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState<PharmacyForm>(null)
  const [selectedPrescription, setSelectedPrescription] = useState<PrescriptionRecord | null>(null)
  const [batchId, setBatchId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [reportKind, setReportKind] = useState<'Damaged' | 'Expired'>('Damaged')
  const [notes, setNotes] = useState('')
  const [restockMedicine, setRestockMedicine] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getInventorySnapshot(), listPrescriptions(), listDispensingHandoffs(), listSales(), getCatalogSnapshot()])
      .then(([inventory, prescriptionRecords, handoffRecords, saleRecords, catalog]) => {
        if (!active) return
        setBatches(inventory.batches)
        setReports(inventory.reports)
        setRestockRequests(inventory.restockRequests)
        setMedicineNames(catalog.medicines.map((medicine) => medicine.name))
        setReorderLevels(Object.fromEntries(catalog.medicines.map((medicine) => [medicine.name, medicine.reorderAt])))
        setSales(saleRecords.map((sale) => ({
          reference: sale.reference,
          date: sale.date,
          customer: sale.customer,
          branchId: sale.branchId,
          payment: sale.payment,
          lines: sale.lines,
          subtotal: sale.subtotal,
          discount: sale.discount,
          total: sale.total,
          status: sale.status,
        })))
        setPrescriptions(prescriptionRecords
          .filter((item) => item.branchId === branchId)
          .map((item) => ({
            id: item.id,
            reference: item.reference,
            branchId: item.branchId,
            patient: item.patient,
            prescriber: item.prescriber,
            prescriptionDate: item.prescriptionDate,
            additionalNotes: item.additionalNotes,
            imagePath: item.imagePath,
            medicine: item.medicine,
            instructions: item.instructions,
            receivedAt: item.receivedAt,
            status: item.status,
            dispensingStatus: item.dispensingStatus,
            verifiedBy: item.verifiedBy,
            verifiedAt: item.verifiedAt,
            items: item.items,
          })))
        setHandoffs(handoffRecords.map((handoff) => ({
          id: handoff.id,
          prescriptionId: handoff.prescriptionId,
          branchId: handoff.branchId,
          patient: handoff.patient,
          items: handoff.items,
          status: handoff.status,
          createdAt: handoff.createdAt,
          saleReference: handoff.saleReference,
        })))
      })
      .catch((loadError: unknown) => {
        console.error('Could not load pharmacy inventory data.', loadError)
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load pharmacy inventory.')
      })
    return () => {
      active = false
    }
  }, [branchId])

  const branchSales = useMemo(() => sales.filter((sale) => sale.branchId === branchId), [branchId, sales])
  const todaysCompletedSales = branchSales.filter((sale) =>
    sale.status === 'Completed' && dateKeyInTimeZone(sale.date, timeZone) === todayIso,
  )
  const todaysSalesTotal = todaysCompletedSales.reduce((sum, sale) => sum + sale.total, 0)
  const todaysCashTotal = todaysCompletedSales.filter((sale) => sale.payment === 'Cash').reduce((sum, sale) => sum + sale.total, 0)
  const todaysDigitalTotal = todaysCompletedSales.filter((sale) => sale.payment !== 'Cash').reduce((sum, sale) => sum + sale.total, 0)
  const customers = useMemo(() => {
    const grouped = new Map<string, { name: string; sales: SaleRecord[]; prescriptions: PrescriptionRecord[]; units: number }>()
    for (const sale of branchSales) {
      const customer = grouped.get(sale.customer) ?? { name: sale.customer, sales: [], prescriptions: [], units: 0 }
      customer.sales.push(sale)
      customer.units += sale.lines.reduce((sum, line) => sum + line.quantity, 0)
      grouped.set(sale.customer, customer)
    }
    for (const prescription of prescriptions) {
      const customer = grouped.get(prescription.patient) ?? { name: prescription.patient, sales: [], prescriptions: [], units: 0 }
      customer.prescriptions.push(prescription)
      grouped.set(prescription.patient, customer)
    }
    return [...grouped.values()].sort((left, right) => right.sales.length - left.sales.length)
  }, [branchSales, prescriptions])

  const visiblePrescriptions = prescriptions.filter((item) => {
    const matchesView = view === 'Dispensing' ? ['Verified', 'Ready for payment'].includes(item.status) : true
    const matchesSearch = `${item.id} ${item.patient} ${item.prescriber} ${item.medicine}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesView && matchesSearch
  })
  const visibleCustomers = customers.filter((customer) => `${customer.name} ${customer.sales.flatMap((sale) => sale.lines.map((line) => line.name)).join(' ')} ${customer.prescriptions.map((item) => item.medicine).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  const branchBatches = batches.filter((batch) => batch.branchId === branchId)
  const medicineAvailability = [...new Set([...medicineNames, ...branchBatches.map((batch) => batch.medicine)])]
    .map((name) => {
      const available = branchBatches
        .filter((batch) => batch.medicine === name && batch.expiryDate >= todayIso)
        .reduce((sum, batch) => sum + batch.quantity, 0)
      const reorderAt = reorderLevels[name] ?? 0
      return { name, available, reorderAt }
    })
    .sort((left, right) => left.available - right.available || left.name.localeCompare(right.name))
  const lowStockMedicines = medicineAvailability.filter((item) => item.available <= item.reorderAt)
  const nearExpiryBatches = branchBatches.filter((batch) => {
    const daysLeft = calendarDaysBetween(todayIso, batch.expiryDate)
    return batch.quantity > 0 && daysLeft >= 0 && daysLeft <= 90
  }).sort((left, right) => left.expiryDate.localeCompare(right.expiryDate))
  const expiringMedicineNames = new Set(nearExpiryBatches.map((batch) => batch.medicine))
  const pendingPrescriptions = prescriptions.filter((item) => ['Pending', 'Under review'].includes(item.status))
  const recentDispensing = branchSales.filter((sale) => sale.status === 'Completed')
    .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, 5)
  const frequentlyDispensed = branchSales.filter((sale) => sale.status === 'Completed')
    .flatMap((sale) => sale.lines)
    .reduce((totals, line) => totals.set(line.name, (totals.get(line.name) ?? 0) + line.quantity), new Map<string, number>())
  const topMedicines = [...frequentlyDispensed.entries()].sort((left, right) => right[1] - left[1]).slice(0, 5)

  const updateStatus = async (item: PrescriptionRecord, status: PrescriptionStatus) => {
    await updatePrescriptionStatus(item.id, status)
    setPrescriptions((current) => current.map((record) =>
      record.id === item.id ? { ...record, status } : record,
    ))
  }

  const pendingHandoffs = handoffs.filter((item) => item.branchId === branchId && item.status === 'Awaiting payment')
  const reservedQuantity = (id: string) => pendingHandoffs.flatMap((handoff) => handoff.items)
    .filter((item) => item.batchId === id)
    .reduce((sum, item) => sum + item.quantity, 0)
  const eligibleBatches = batches.filter((batch) =>
    batch.branchId === branchId &&
    batch.medicine.toLowerCase() === selectedPrescription?.medicine.toLowerCase() &&
    batch.expiryDate >= todayIso &&
    batch.quantity > reservedQuantity(batch.id),
  )
  const reportableBatches = batches.filter((batch) =>
    batch.branchId === branchId &&
    batch.quantity > 0 &&
    (reportKind !== 'Expired' || batch.expiryDate < todayIso),
  )

  const openDispensingForm = (item: PrescriptionRecord) => {
    setSelectedPrescription(item)
    setBatchId('')
    setQuantity('1')
    setForm('dispense')
    setError('')
    setMessage('')
  }

  const submitDispensing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedPrescription) return
    const selectedBatch = eligibleBatches.find((batch) => batch.id === batchId)
    const units = Number(quantity)
    if (!selectedBatch || !Number.isInteger(units) || units < 1 || units > selectedBatch.quantity - reservedQuantity(selectedBatch.id)) {
      setError('Select an unexpired batch at your branch and enter a quantity within its available stock.')
      return
    }
    try {
      await createDispensingHandoff({
        branchId,
        patient: selectedPrescription.patient,
        prescriptionId: selectedPrescription.id,
        items: [{
          medicine: selectedBatch.medicine,
          quantity: units,
          batchId: selectedBatch.id,
          batchNumber: selectedBatch.batchNumber,
          price: selectedBatch.medicine.startsWith('Paracetamol') ? 1.5 : selectedBatch.medicine.startsWith('Amoxicillin') ? 2 : selectedBatch.medicine.startsWith('Vitamin C') ? 3 : 4.25,
        }],
      })
      const handoffRecords = await listDispensingHandoffs()
      setHandoffs(handoffRecords.map((handoff) => ({
        id: handoff.id,
        prescriptionId: handoff.prescriptionId,
        branchId: handoff.branchId,
        patient: handoff.patient,
        items: handoff.items,
        status: handoff.status,
        createdAt: handoff.createdAt,
        saleReference: handoff.saleReference,
      })))
    } catch (storageError) {
      console.error('Could not save dispensing handoff.', storageError)
      setError(storageError instanceof Error ? storageError.message : 'Could not save this payment handoff.')
      return
    }
    setForm(null)
    setMessage(`${selectedPrescription.medicine} is ready for payment.`)
    setError('')
  }

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const selectedBatch = reportableBatches.find((batch) => batch.id === batchId)
    const units = Number(quantity)
    if (!selectedBatch || !Number.isInteger(units) || units < 1 || units > selectedBatch.quantity || !notes.trim()) {
      setError('Select a branch batch, enter a valid quantity, and describe the issue.')
      return
    }
    try {
      await submitInventoryIssueReport({
        branchId,
        batchId: selectedBatch.id,
        kind: reportKind,
        quantity: units,
        notes: notes.trim(),
      })
      const inventory = await getInventorySnapshot()
      setReports(inventory.reports)
      setMessage(`${reportKind} stock report submitted for manager review; inventory was not changed.`)
      setForm(null)
      setNotes('')
      setError('')
    } catch (storageError) {
      console.error('Could not save inventory report.', storageError)
      setError(storageError instanceof Error ? storageError.message : 'Could not save this inventory report.')
    }
  }

  const submitRestock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const units = Number(quantity)
    if (!restockMedicine || !Number.isInteger(units) || units < 1) {
      setError('Select a medicine and enter a positive whole-number quantity.')
      return
    }
    try {
      await submitInventoryRestockRequest({
        branchId,
        medicine: restockMedicine,
        quantity: units,
        notes: notes.trim(),
      })
      const inventory = await getInventorySnapshot()
      setRestockRequests(inventory.restockRequests)
      setMessage('Restock request sent to branch management for review.')
      setForm(null)
      setNotes('')
      setError('')
    } catch (storageError) {
      console.error('Could not save restock request.', storageError)
      setError(storageError instanceof Error ? storageError.message : 'Could not save this restock request.')
    }
  }

  const receivePrescription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!patient.trim() || !prescriber.trim() || prescriptionItems.length === 0) {
      setError('Enter the patient, prescriber, and at least one medicine exactly as written.')
      return
    }
    try {
      await createPrescription({
        branchId,
        patient: patient.trim(),
        prescriber: prescriber.trim(),
        prescriptionDate: prescriptionDate || new Date().toISOString().slice(0, 10),
        additionalNotes: additionalNotes.trim(),
        imagePath: imagePath.trim() || undefined,
        items: prescriptionItems,
      })
      const records = await listPrescriptions()
      setPrescriptions(records
        .filter((item) => item.branchId === branchId)
        .map((item) => ({
          id: item.id,
          reference: item.reference,
          branchId: item.branchId,
          patient: item.patient,
          prescriber: item.prescriber,
          prescriptionDate: item.prescriptionDate,
          additionalNotes: item.additionalNotes,
          imagePath: item.imagePath,
          medicine: item.medicine,
          instructions: item.instructions,
          receivedAt: item.receivedAt,
          status: item.status,
          dispensingStatus: item.dispensingStatus,
          verifiedBy: item.verifiedBy,
          verifiedAt: item.verifiedAt,
          items: item.items,
        })))
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not save this prescription.')
      return
    }
    setPatient('')
    setPrescriber('')
    setMedicine('')
    setInstructions('')
    setPrescriptionDate('')
    setAdditionalNotes('')
    setImagePath('')
    setStrength('')
    setDosage('')
    setQuantityPrescribed('1')
    setPrescriptionItems([])
    setShowNewForm(false)
  }

  const title = view === 'Dashboard' ? 'Pharmacist Dashboard' : view === 'Customers' ? 'Customer & Dispensing History' : view === 'Dispensing' ? 'Dispensing Queue' : 'Prescription Management'

  if (view === 'Dashboard') {
    const stats = [
      { label: 'Available medicines', value: String(medicineAvailability.filter((item) => item.available > 0).length), icon: Pill, tone: 'mint' },
      { label: 'Pending prescriptions', value: String(pendingPrescriptions.length), icon: ClipboardList, tone: 'lilac' },
      { label: 'Low-stock medicines', value: String(lowStockMedicines.length), icon: Boxes, tone: 'amber' },
      { label: 'Expiring within 90 days', value: String(expiringMedicineNames.size), icon: CalendarClock, tone: '#365B3D' },
      { label: 'Sales today', value: formatETB(todaysSalesTotal), icon: CircleDollarSign, tone: 'mint' },
      { label: 'Transactions today', value: String(todaysCompletedSales.length), icon: ReceiptText, tone: 'lilac' },
      { label: 'Cash payments', value: formatETB(todaysCashTotal), icon: Banknote, tone: 'amber' },
      { label: 'Card & mobile', value: formatETB(todaysDigitalTotal), icon: CreditCard, tone: '#365B3D' },
    ]

    return (
      <section className="pharmacy-page" aria-labelledby="pharmacy-page-title">
        <header className="pharmacy-heading">
          <div>
            <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Pharmacist</b></div>
            <h1 id="pharmacy-page-title">Pharmacist Dashboard</h1>
            <p>Prescription care, medicine safety, dispensing, and point-of-sale activity for {branchName ?? 'your branch'}.</p>
          </div>
          <div className="pharmacy-heading-actions">
            <button className="pharmacy-secondary-button" type="button" onClick={() => onNavigate('Prescriptions')}>Review prescriptions</button>
            <button className="pharmacy-primary-button" type="button" onClick={() => onNavigate('Dispensing')}>Open dispensing queue</button>
            <button className="pharmacy-secondary-button" type="button" onClick={() => onNavigate('Sales & POS')}>Open POS</button>
          </div>
        </header>

        <section className="pharmacy-dashboard-stats" aria-label="Pharmacy summary">
          {stats.map(({ label, value, icon: Icon, tone }) => (
            <article className="pharmacy-dashboard-stat" key={label}>
              <span className={`pharmacy-dashboard-stat-icon pharmacy-dashboard-stat-icon--${tone}`}><Icon size={18} /></span>
              <small>{label}</small>
              <strong>{value}</strong>
            </article>
          ))}
        </section>

        <section className="pharmacy-dashboard-grid">
          <article className="pharmacy-record-panel">
            <header><span><ClipboardList size={16} /></span><div><h2>Pending prescriptions</h2><p>{pendingPrescriptions.length} awaiting review · branch only</p></div><button className="pharmacy-panel-link" type="button" onClick={() => onNavigate('Prescriptions')}>View queue <ArrowRight size={13} /></button></header>
            {pendingPrescriptions.length ? <div className="pharmacy-prescription-list">{pendingPrescriptions.slice(0, 4).map((item) => <article key={item.id}><div className="pharmacy-prescription-icon"><Pill size={16} /></div><div className="pharmacy-record-main"><b>{item.patient}</b><small>{item.id} · {formatReceivedAt(item.receivedAt, timeZone)}</small><p>{item.medicine} · {item.status}</p></div><span className="pharmacy-status">{item.status}</span></article>)}</div> : <p className="pharmacy-empty-state">No prescriptions are waiting for review.</p>}
          </article>

          <article className="pharmacy-record-panel">
            <header><span><Activity size={16} /></span><div><h2>Recent dispensing</h2><p>Completed prescription payments</p></div><button className="pharmacy-panel-link" type="button" onClick={() => onNavigate('Dispensing')}>View queue <ArrowRight size={13} /></button></header>
            {recentDispensing.length ? <div className="pharmacy-prescription-list">{recentDispensing.map((sale) => <article key={sale.reference}><div className="pharmacy-prescription-icon"><Package size={16} /></div><div className="pharmacy-record-main"><b>{sale.customer}</b><small>{sale.reference} · {formatReceivedAt(sale.date, timeZone)}</small><p>{sale.lines.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</p></div><span className="pharmacy-status pharmacy-status--dispensed">Completed</span></article>)}</div> : <p className="pharmacy-empty-state">No recent dispensing activity has been recorded.</p>}
          </article>

          <article className="pharmacy-record-panel">
            <header><span><CalendarClock size={16} /></span><div><h2>Near-expiry batches</h2><p>Unexpired stock within 90 days</p></div></header>
            {nearExpiryBatches.length ? <div className="pharmacy-dashboard-list">{nearExpiryBatches.slice(0, 5).map((batch) => <div key={batch.id}><span><b>{batch.medicine}</b><small>Batch {batch.batchNumber} · {batch.quantity} units</small></span><time>{formatDateOnly(batch.expiryDate)}</time></div>)}</div> : <p className="pharmacy-empty-state">No batches are near expiry.</p>}
          </article>

          <article className="pharmacy-record-panel">
            <header><span><Boxes size={16} /></span><div><h2>Medicine availability</h2><p>Branch stock in unexpired batches</p></div></header>
            {medicineAvailability.length ? <div className="pharmacy-dashboard-list">{medicineAvailability.slice(0, 6).map((item) => <div key={item.name}><span><b>{item.name}</b><small>{item.available <= item.reorderAt ? 'Restock attention' : 'Available'}</small></span><strong className={item.available <= item.reorderAt ? 'pharmacy-availability-low' : ''}>{item.available} units</strong></div>)}</div> : <p className="pharmacy-empty-state">No branch stock has been recorded.</p>}
          </article>

          <article className="pharmacy-record-panel pharmacy-dashboard-bottom">
            <header><span><Pill size={16} /></span><div><h2>Frequently dispensed medicines</h2><p>From completed sales at this branch</p></div></header>
            {topMedicines.length ? <div className="pharmacy-dashboard-list">{topMedicines.map(([name, units]) => <div key={name}><span><b>{name}</b><small>Completed sale quantity</small></span><strong>{units} units</strong></div>)}</div> : <p className="pharmacy-empty-state">No completed sales have been recorded at this branch.</p>}
          </article>
        </section>
        <footer className="pharmacy-footer"><span>Branch-scoped records · synced with the server</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>
    )
  }

  return (
    <section className="pharmacy-page" aria-labelledby="pharmacy-page-title">
      <header className="pharmacy-heading">
        <div>
          <div className="breadcrumbs"><span>Pharmacy</span><span>/</span><b>{title}</b></div>
          <h1 id="pharmacy-page-title">{title}</h1>
          <p>{view === 'Customers' ? `Customer sales and dispensing records for ${branchName ?? 'your branch'}.` : `Prescription workflow for ${branchName ?? 'your branch'}. Use the directions on the original prescription; this workspace does not provide dosing advice.`}</p>
        </div>
        {view === 'Prescriptions' && <button className="pharmacy-primary-button" type="button" onClick={() => { setShowNewForm(true); setPrescriptionDate(new Date().toISOString().slice(0, 10)); setError(''); setMessage('') }}><FilePlus2 size={15} /> Add New Prescription</button>}
        {view === 'Dispensing' && <div className="pharmacy-heading-actions"><span className="pharmacy-queue-count">{pendingHandoffs.length} awaiting payment</span><button className="pharmacy-secondary-button" type="button" onClick={() => { setForm('report'); setBatchId(''); setQuantity('1'); setNotes(''); setError('') }}>Report stock issue</button><button className="pharmacy-primary-button" type="button" onClick={() => { setForm('restock'); setRestockMedicine(''); setQuantity('1'); setNotes(''); setError('') }}>Request restock</button></div>}
      </header>

      {message && <div className="pharmacy-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}
      {error && !showNewForm && <div className="pharmacy-error" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X size={14} /></button></div>}

      <label className="pharmacy-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={view === 'Customers' ? 'Search customers or medicines' : 'Search prescriptions'} aria-label={`Search ${title.toLowerCase()}`} /></label>

      {view === 'Dispensing' && <section className="pharmacy-record-panel pharmacy-handoff-panel" aria-label="Payment handoffs">
        <header><span><ClipboardList size={16} /></span><div><h2>Payment handoffs</h2><p>Complete payment in POS. Stock is deducted only after a completed sale.</p></div></header>
        {pendingHandoffs.length ? <div className="pharmacy-prescription-list">{pendingHandoffs.map((handoff) => <article key={handoff.id}><div className="pharmacy-prescription-icon"><Pill size={16} /></div><div className="pharmacy-record-main"><b>{handoff.patient}</b><small>{handoff.prescriptionId ?? handoff.id} · {formatReceivedAt(handoff.createdAt, timeZone)}</small><p>{handoff.items.map((item) => `${item.medicine} · ${item.quantity} · batch ${item.batchNumber}`).join(', ')}</p></div><span className="pharmacy-status">Awaiting payment</span></article>)}</div> : <p className="pharmacy-empty-state">No dispensing handoffs are waiting for payment.</p>}
      </section>}
      {view === 'Dispensing' && <section className="pharmacy-request-grid" aria-label="Inventory reports and restock requests">
        <section className="pharmacy-record-panel"><header><span><ClipboardList size={16} /></span><div><h2>Stock issue reports</h2><p>{reports.filter((item) => item.branchId === branchId).length} submitted · manager review</p></div></header>
          {reports.filter((item) => item.branchId === branchId).slice(0, 4).map((item) => <article className="pharmacy-request-row" key={item.id}><div><b>{item.kind}: {item.medicine}</b><small>Batch {item.batchNumber} · {item.quantity} units · {formatReceivedAt(item.createdAt, timeZone)}</small><p>{item.notes}</p></div><span className="pharmacy-status">{item.status}</span></article>)}
          {!reports.some((item) => item.branchId === branchId) && <p className="pharmacy-empty-state">No stock issues reported.</p>}
        </section>
        <section className="pharmacy-record-panel"><header><span><ClipboardList size={16} /></span><div><h2>Restock requests</h2><p>{restockRequests.filter((item) => item.branchId === branchId).length} submitted · branch management</p></div></header>
          {restockRequests.filter((item) => item.branchId === branchId).slice(0, 4).map((item) => <article className="pharmacy-request-row" key={item.id}><div><b>{item.medicine} · {item.quantity} units</b><small>{formatReceivedAt(item.createdAt, timeZone)}{item.notes ? ` · ${item.notes}` : ''}</small></div><span className="pharmacy-status">{item.status}</span></article>)}
          {!restockRequests.some((item) => item.branchId === branchId) && <p className="pharmacy-empty-state">No restock requests submitted.</p>}
        </section>
      </section>}

      {view === 'Customers' ? (
        <section className="pharmacy-record-panel" aria-label="Customer dispensing history">
          <header><span><UserRound size={16} /></span><div><h2>Customer records</h2><p>History is limited to completed and recorded sales at your branch.</p></div></header>
          {visibleCustomers.length ? <div className="pharmacy-customer-list">{visibleCustomers.map((customer) => {
            const lastSale = customer.sales.reduce<SaleRecord | null>((latest, sale) => !latest || new Date(sale.date) > new Date(latest.date) ? sale : latest, null)
            const medicineNames = [...new Set(customer.sales.flatMap((sale) => sale.lines.map((line) => line.name)))]
            const lastPrescription = customer.prescriptions.reduce<PrescriptionRecord | null>((latest, item) => !latest || new Date(item.receivedAt) > new Date(latest.receivedAt) ? item : latest, null)
            const lastActivity = !lastSale || (lastPrescription && new Date(lastPrescription.receivedAt) > new Date(lastSale.date))
              ? lastPrescription?.receivedAt ?? ''
              : lastSale.date
            const historyCount = customer.sales.length + customer.prescriptions.length
            return <article key={customer.name}><div className="pharmacy-person-icon"><UserRound size={16} /></div><div className="pharmacy-record-main"><b>{customer.name}</b><small>{customer.sales.length} sale{customer.sales.length === 1 ? '' : 's'} · {customer.units} units dispensed · {customer.prescriptions.length} prescription{customer.prescriptions.length === 1 ? '' : 's'}</small><p>{[...medicineNames, ...customer.prescriptions.map((item) => `${item.medicine} (${item.status})`)].join(', ')}</p></div><time>{historyCount ? formatReceivedAt(lastActivity, timeZone) : ''}</time></article>
          })}</div> : <p className="pharmacy-empty-state">No customer history matches this search.</p>}
        </section>
      ) : (
        <section className="pharmacy-record-panel" aria-label={title}>
          <header><span><ClipboardList size={16} /></span><div><h2>{view === 'Dispensing' ? 'Verified prescriptions' : 'Prescription register'}</h2><p>{visiblePrescriptions.length} record{visiblePrescriptions.length === 1 ? '' : 's'} · {branchName}</p></div></header>
          {visiblePrescriptions.length ? <div className="pharmacy-prescription-list">{visiblePrescriptions.map((item) => (
            <article key={item.id}>
              <div className="pharmacy-prescription-icon"><Pill size={16} /></div>
              <div className="pharmacy-record-main"><div className="pharmacy-record-title"><b>{item.patient}</b><span className={`pharmacy-status pharmacy-status--${item.status.toLowerCase().replaceAll(' ', '-')}`}>{item.status}</span></div><small>{item.reference || item.id} · Prescription date {item.prescriptionDate || formatReceivedAt(item.receivedAt, timeZone).slice(0, 10)} · Prescribed by {item.prescriber}</small><p>{item.items.map((line) => `${line.medicine}${line.strength ? ` ${line.strength}` : ''} × ${line.quantityPrescribed}${line.quantityDispensed ? ` (${line.quantityDispensed} dispensed)` : ''}`).join(' · ')}</p><p className="pharmacy-instructions"><b>Dispensing:</b> {item.dispensingStatus}{item.verifiedBy ? ` · Verified by ${item.verifiedBy}${item.verifiedAt ? ` on ${formatReceivedAt(item.verifiedAt, timeZone)}` : ''}` : ''}</p></div>
              <div className="pharmacy-record-actions">
                {view === 'Prescriptions' && item.status === 'Pending' && <button type="button" onClick={() => updateStatus(item, 'Under review')}>Start review</button>}
                {view === 'Prescriptions' && item.status === 'Under review' && <button type="button" onClick={() => updateStatus(item, 'Verified')}><Check size={13} /> Verify</button>}
                {view === 'Prescriptions' && ['Pending', 'Under review'].includes(item.status) && <button className="pharmacy-reject-button" type="button" onClick={() => updateStatus(item, 'Rejected')}>Reject</button>}
                {view === 'Dispensing' && item.status === 'Verified' && <button type="button" onClick={() => openDispensingForm(item)}><Check size={13} /> Select batch &amp; hand off</button>}
                {view === 'Dispensing' && item.status === 'Ready for payment' && <span className="pharmacy-status">Ready for payment</span>}
              </div>
            </article>
          ))}</div> : <p className="pharmacy-empty-state">{view === 'Dispensing' ? 'No verified prescriptions are ready to dispense.' : 'No prescriptions match this search.'}</p>}
        </section>
      )}

      <footer className="pharmacy-footer"><span>Branch-scoped records · synced with the server</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>

      {showNewForm && <div className="pharmacy-modal-backdrop" role="presentation"><section className="pharmacy-modal" role="dialog" aria-modal="true" aria-labelledby="receive-prescription-title">
        <header><span><FilePlus2 size={17} /></span><div><h2 id="receive-prescription-title">Receive prescription</h2><p>Record the directions exactly as provided by the prescriber.</p></div><button type="button" aria-label="Close form" onClick={() => setShowNewForm(false)}><X size={17} /></button></header>
        <form onSubmit={receivePrescription}>
          <div className="pharmacy-form-grid">
          <label htmlFor="prescription-patient">Patient name</label><input id="prescription-patient" value={patient} onChange={(event) => setPatient(event.target.value)} autoFocus />
          <label htmlFor="prescription-prescriber">Prescriber</label><input id="prescription-prescriber" value={prescriber} onChange={(event) => setPrescriber(event.target.value)} />
          <label htmlFor="prescription-date">Prescription date</label><input id="prescription-date" type="date" value={prescriptionDate} onChange={(event) => setPrescriptionDate(event.target.value)} />
          </div>
          <fieldset className="pharmacy-medicine-form">
            <legend>Add medicines</legend>
            <label htmlFor="prescription-medicine">Medicine</label><select id="prescription-medicine" value={medicine} onChange={(event) => setMedicine(event.target.value)}><option value="">Select a catalog medicine</option>{medicineNames.map((name) => <option key={name}>{name}</option>)}</select>
            <div className="pharmacy-form-grid">
              <span><label htmlFor="prescription-strength">Medicine strength</label><input id="prescription-strength" value={strength} onChange={(event) => setStrength(event.target.value)} placeholder="e.g. 500 mg" /></span>
              <span><label htmlFor="prescription-dosage">Prescribed dosage</label><input id="prescription-dosage" value={dosage} onChange={(event) => setDosage(event.target.value)} placeholder="e.g. 1 tablet twice daily" /></span>
              <span><label htmlFor="prescription-quantity">Quantity prescribed</label><input id="prescription-quantity" type="number" min="1" step="1" value={quantityPrescribed} onChange={(event) => setQuantityPrescribed(event.target.value)} /></span>
            </div>
            <label htmlFor="prescription-instructions">Usage instructions</label><textarea id="prescription-instructions" rows={2} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
            <button type="button" className="pharmacy-add-medicine" onClick={() => {
              const quantity = Number(quantityPrescribed)
              if (!medicine || !Number.isSafeInteger(quantity) || quantity <= 0) {
                setError('Select a medicine and enter a positive prescribed quantity.')
                return
              }
              setPrescriptionItems((current) => [...current.filter((item) => item.medicine !== medicine), {
                medicine,
                strength: strength.trim(),
                dosage: dosage.trim(),
                instructions: instructions.trim(),
                quantityPrescribed: quantity,
                additionalNotes: '',
              }])
              setMedicine('')
              setStrength('')
              setDosage('')
              setInstructions('')
              setQuantityPrescribed('1')
              setError('')
            }}>Add medicine</button>
          </fieldset>
          {prescriptionItems.length > 0 && <div className="pharmacy-added-medicines">{prescriptionItems.map((item) => <article key={item.medicine}><div><b>{item.medicine}{item.strength ? ` · ${item.strength}` : ''}</b><small>{item.dosage || 'Dosage not entered'} · {item.quantityPrescribed} units</small></div><button type="button" aria-label={`Remove ${item.medicine}`} onClick={() => setPrescriptionItems((current) => current.filter((entry) => entry.medicine !== item.medicine))}><X size={13} /></button></article>)}</div>}
          <label htmlFor="prescription-notes">Additional notes</label><textarea id="prescription-notes" rows={2} value={additionalNotes} onChange={(event) => setAdditionalNotes(event.target.value)} />
          <label htmlFor="prescription-image">Optional prescription image reference</label><input id="prescription-image" value={imagePath} onChange={(event) => setImagePath(event.target.value)} placeholder="Image filename or secure document reference" />
          <p className="pharmacy-safety-note">Do not infer or change a dose here. Verify the prescription and follow your pharmacy’s professional procedures.</p>
          {error && <p className="pharmacy-error-text" role="alert">{error}</p>}
          <div className="pharmacy-modal-actions"><button type="button" onClick={() => setShowNewForm(false)}>Cancel</button><button type="submit"><Check size={14} /> Add to review queue</button></div>
        </form>
      </section></div>}

      {form && <div className="pharmacy-modal-backdrop" role="presentation"><section className="pharmacy-modal" role="dialog" aria-modal="true" aria-labelledby="pharmacy-action-title">
        <header><span><Pill size={17} /></span><div><h2 id="pharmacy-action-title">{form === 'dispense' ? 'Prepare payment handoff' : form === 'report' ? 'Report damaged or expired stock' : 'Request branch restock'}</h2><p>{form === 'dispense' ? 'Choose an available, unexpired batch. This reserves the units until POS payment.' : 'This creates a management request and does not change stock or authorize a purchase.'}</p></div><button type="button" aria-label="Close form" onClick={() => setForm(null)}><X size={17} /></button></header>
        <form onSubmit={form === 'dispense' ? submitDispensing : form === 'report' ? submitReport : submitRestock}>
          {form === 'dispense' && <><label>Prescription</label><input value={`${selectedPrescription?.patient ?? ''} · ${selectedPrescription?.medicine ?? ''}`} readOnly /><label htmlFor="dispensing-batch">Available unexpired batch</label><select id="dispensing-batch" value={batchId} onChange={(event) => setBatchId(event.target.value)}><option value="">Select a batch</option>{eligibleBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.quantity - reservedQuantity(batch.id)} available · expires {formatDateOnly(batch.expiryDate)}</option>)}</select></>}
          {form === 'report' && <><label htmlFor="inventory-report-kind">Issue type</label><select id="inventory-report-kind" value={reportKind} onChange={(event) => { setReportKind(event.target.value as 'Damaged' | 'Expired'); setBatchId('') }}><option>Damaged</option><option>Expired</option></select><label htmlFor="inventory-report-batch">Branch batch</label><select id="inventory-report-batch" value={batchId} onChange={(event) => setBatchId(event.target.value)}><option value="">Select a batch</option>{reportableBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.medicine} · {batch.batchNumber} · {batch.quantity} on hand · expires {formatDateOnly(batch.expiryDate)}</option>)}</select></>}
          {form === 'restock' && <><label htmlFor="restock-medicine">Medicine</label><select id="restock-medicine" value={restockMedicine} onChange={(event) => setRestockMedicine(event.target.value)}><option value="">Select a catalog medicine</option>{medicineNames.map((name) => <option key={name}>{name}</option>)}</select></>}
          <label htmlFor="pharmacy-action-quantity">Quantity (whole units)</label><input id="pharmacy-action-quantity" type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          {form !== 'dispense' && <><label htmlFor="pharmacy-action-notes">{form === 'report' ? 'Issue details' : 'Request notes (optional)'}</label><textarea id="pharmacy-action-notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></>}
          {form === 'dispense' && <p className="pharmacy-safety-note">Record the batch and quantity, then complete payment in POS. Only a successful sale deducts stock.</p>}
          {error && <p className="pharmacy-error-text" role="alert">{error}</p>}
          <div className="pharmacy-modal-actions"><button type="button" onClick={() => setForm(null)}>Cancel</button><button type="submit"><Check size={14} /> {form === 'dispense' ? 'Prepare payment' : form === 'report' ? 'Submit report' : 'Send request'}</button></div>
        </form>
      </section></div>}
    </section>
  )
}

export default PharmacyWorkspace
