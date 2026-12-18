import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDownToLine, Building2, CalendarDays, Check, ChevronDown, CircleDollarSign, Clock3, Eye, FileText, Plus, Search, ShoppingCart, SlidersHorizontal, Trash2, Truck, X } from 'lucide-react'
import './PurchaseManagement.css'
import { useAuth } from '../../context/AuthContext.tsx'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'
import { createPurchase, listPurchases, listSuppliers, updatePurchaseStatus as updatePurchaseStatusApi, type ApiPurchase, type ApiSupplier } from '../../api/procurement.ts'
import { getCatalogSnapshot } from '../../api/catalog.ts'
import { listApiBranches, type ApiBranch } from '../../api/branches.ts'
import { formatETB } from '../../utils/currency.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { addCalendarDays, dateKeyInTimeZone, formatDateOnly } from '../../utils/dateTime.ts'
import SupplierManagement from './SupplierManagement.tsx'

interface PurchaseLineDraft {
  id: number
  medicine: string
  quantity: string
  unitCost: string
}

const dateFromToday = (days: number, timeZone: string) => addCalendarDays(dateKeyInTimeZone(new Date(), timeZone), days)

const displayDate = (date: string) => formatDateOnly(date)

interface PurchaseManagementProps {
  onNavigateSuppliers: () => void
  onNavigateReceiving?: (purchase: PurchaseRecord) => void
}

const purchaseTotal = (purchase: PurchaseRecord) => purchase.items.reduce((total, item) => total + item.quantity * item.unitCost, 0)

function PurchaseManagement({ onNavigateSuppliers, onNavigateReceiving }: PurchaseManagementProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const isBranchManager = user?.role === 'MANAGER'
  const isInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const branchName = user?.branchName ?? null
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([])
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [branchLoading, setBranchLoading] = useState(isOwner)
  const [branchError, setBranchError] = useState('')
  const [medicines, setMedicines] = useState<string[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [isSupplierEditorOpen, setIsSupplierEditorOpen] = useState(false)
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseRecord | null>(null)
  const [supplier, setSupplier] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(dateFromToday(0, timeZone))
  const [expectedDate, setExpectedDate] = useState(dateFromToday(14, timeZone))
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<PurchaseLineDraft[]>([{ id: 1, medicine: '', quantity: '', unitCost: '' }])
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')
  const branchId = isOwner ? selectedBranchId : user?.branchId ?? ''

  const updateSupplierOptions = (records: ApiSupplier[]) => {
    const activeSuppliers = records.filter((record) => record.status === 'Active').map((record) => record.name)
    setSuppliers(activeSuppliers)
    setSupplier((current) => activeSuppliers.includes(current) ? current : '')
  }

  useEffect(() => {
    if (!isOwner) return
    let active = true
    listApiBranches()
      .then((records) => {
        if (!active) return
        const activeBranches = records.filter((branch) => branch.active)
        setBranches(activeBranches)
        setSelectedBranchId((current) =>
          activeBranches.some((branch) => branch.id === current) ? current : activeBranches[0]?.id ?? '',
        )
        setBranchError(activeBranches.length ? '' : 'No active branches are available for purchase orders.')
      })
      .catch((error: unknown) => {
        if (active) setBranchError(error instanceof Error ? error.message : 'Could not load branches.')
      })
      .finally(() => {
        if (active) setBranchLoading(false)
      })
    return () => { active = false }
  }, [isOwner])

  useEffect(() => {
    let active = true
    Promise.all([listPurchases(), listSuppliers()])
      .then(([records, supplierRecords]) => {
        if (!active) return
        setPurchases(records.map((purchase: ApiPurchase): PurchaseRecord => ({
          id: Number(String(purchase.reference).split('-').at(-1)) || 0,
          reference: purchase.reference,
          branchId: purchase.branchId,
          branch: purchase.branch,
          purchaseDate: purchase.purchaseDate,
          expectedDate: purchase.expectedDate,
          supplier: purchase.supplier,
          status: purchase.status,
          items: purchase.items.map((item, index) => ({
            id: index + 1,
            medicine: item.medicine,
            quantity: item.quantity,
            unitCost: item.unitCost,
            receivedQuantity: item.receivedQuantity,
          })),
          notes: purchase.notes,
        })))
        setSuppliers(supplierRecords.filter((supplier) => supplier.status === 'Active').map((supplier) => supplier.name))
      })
      .catch((error: unknown) => {
        if (active) setFormError(error instanceof Error ? error.message : 'Could not load purchases.')
      })
    getCatalogSnapshot()
      .then((catalog) => {
        if (!active) return
        const medicineNames = catalog.medicines.map((medicine) => medicine.name)
        setMedicines(medicineNames)
        setLines((current) => current.map((line) => line.medicine ? line : { ...line, medicine: medicineNames[0] ?? '' }))
        setCatalogError(medicineNames.length ? '' : 'No medicines are available in the catalog.')
      })
      .catch((error: unknown) => {
        if (active) setCatalogError(error instanceof Error ? error.message : 'Could not load the medicine catalog.')
      })
      .finally(() => {
        if (active) setCatalogLoading(false)
      })
    return () => { active = false }
  }, [])

  const visiblePurchases = isOwner
    ? purchases
    : isInventoryStaff
      ? purchases
      : isBranchManager
      ? purchases.filter((purchase) => (purchase.branchId ?? 'main') === user?.branchId)
      : []
  const filteredPurchases = visiblePurchases.filter((purchase) => {
    const matchesSearch = `${purchase.reference} ${purchase.supplier} ${purchase.items.map((item) => item.medicine).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesStatus = statusFilter === 'All statuses' || purchase.status === statusFilter
    return matchesSearch && matchesStatus
  })
  const completedPurchases = visiblePurchases.filter((purchase) => purchase.status === 'Completed')
  const totalSpent = completedPurchases.reduce((total, purchase) => total + purchaseTotal(purchase), 0)
  const draftTotal = lines.reduce((total, line) => total + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0), 0)
  const receivedQuantity = (purchase: PurchaseRecord, item: PurchaseRecord['items'][number]) =>
    item.receivedQuantity ?? (purchase.status === 'Completed' ? item.quantity : 0)
  const remainingQuantity = (purchase: PurchaseRecord) => purchase.status === 'Completed'
    ? 0
    : purchase.items.reduce((total, item) => total + Math.max(0, item.quantity - receivedQuantity(purchase, item)), 0)

  const openNewPurchase = () => {
    if (catalogLoading || medicines.length === 0 || (isOwner && !selectedBranchId)) return
    setSupplier('')
    setPurchaseDate(dateFromToday(0, timeZone))
    setExpectedDate(dateFromToday(14, timeZone))
    setNotes('')
    setLines([{ id: 1, medicine: medicines[0], quantity: '', unitCost: '' }])
    setFormError('')
    setIsEditorOpen(true)
  }

  const updateLine = (id: number, patch: Partial<PurchaseLineDraft>) => setLines((current) => current.map((line) => line.id === id ? { ...line, ...patch } : line))
  const addLine = () => setLines((current) => [...current, { id: Math.max(0, ...current.map((line) => line.id)) + 1, medicine: medicines[0] ?? '', quantity: '', unitCost: '' }])
  const removeLine = (id: number) => setLines((current) => current.length > 1 ? current.filter((line) => line.id !== id) : current)

  const savePurchase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!branchId) {
      setFormError('Choose a branch for this purchase order.')
      return
    }
    if (!supplier || !purchaseDate || !expectedDate || lines.some((line) => !line.medicine || !line.quantity || !line.unitCost)) {
      setFormError('Complete the supplier, dates, and each purchase line.')
      return
    }
    if (lines.some((line) => !medicines.includes(line.medicine))) {
      setFormError('Choose a medicine from the current catalog for each purchase line.')
      return
    }
    if (lines.some((line) => !Number.isInteger(Number(line.quantity)) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.unitCost)) || Number(line.unitCost) < 0)) {
      setFormError('Quantities must be whole numbers and unit costs cannot be negative.')
      return
    }
    if (expectedDate < purchaseDate) {
      setFormError('Expected delivery cannot be before the purchase date.')
      return
    }

    try {
      await createPurchase({
        branchId,
        supplier,
        purchaseDate,
        expectedDate,
        notes: notes.trim(),
        items: lines.map((line) => ({
          medicine: line.medicine,
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost),
        })),
      })
      const records = await listPurchases()
      setPurchases(records.map((purchase: ApiPurchase): PurchaseRecord => ({
        id: Number(String(purchase.reference).split('-').at(-1)) || 0,
        reference: purchase.reference,
        branchId: purchase.branchId,
        branch: purchase.branch,
        purchaseDate: purchase.purchaseDate,
        expectedDate: purchase.expectedDate,
        supplier: purchase.supplier,
        status: purchase.status,
        items: purchase.items.map((item, index) => ({
          id: index + 1,
          medicine: item.medicine,
          quantity: item.quantity,
          unitCost: item.unitCost,
          receivedQuantity: item.receivedQuantity,
        })),
        notes: purchase.notes,
      })))
      setQuery('')
      setStatusFilter('All statuses')
      setMessage('Purchase order was submitted for Owner approval.')
      setIsEditorOpen(false)
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Could not create the purchase order.')
    }
  }

  const changePurchaseStatus = async (purchase: PurchaseRecord, status: 'Pending' | 'Cancelled') => {
    try {
      await updatePurchaseStatusApi(purchase.reference, status)
      const updated = { ...purchase, status }
      setPurchases((current) => current.map((item) => item.reference === purchase.reference ? updated : item))
      setSelectedPurchase(updated)
      setMessage(`${purchase.reference} ${status === 'Pending' ? 'approved and awaiting delivery' : 'rejected'}.`)
    } catch (statusError) {
      setMessage(statusError instanceof Error ? statusError.message : 'Could not update the purchase.')
    }
  }

  return (
    <section className="purchase-page" aria-labelledby="purchase-page-title">
      <div className="purchase-heading-row">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>{isBranchManager ? branchName : 'Purchases'}</b></div>
          <h1 id="purchase-page-title">{isBranchManager ? 'Branch Purchases' : isInventoryStaff ? 'Purchase Orders Across Branches' : 'Purchases & Purchase Details'}</h1>
          <p>{isBranchManager ? `Create purchase requests for ${branchName}; the Owner gives final approval.` : isInventoryStaff ? 'Track approved orders and record deliveries for any branch.' : 'Manage supplier orders, delivery timelines, and purchase totals.'}</p>
        </div>
        <div className="purchase-heading-actions"><button className="purchase-suppliers-button" type="button" onClick={onNavigateSuppliers}><Truck size={14} /> Suppliers</button>{isOwner && <button className="purchase-suppliers-button" type="button" onClick={() => setIsSupplierEditorOpen(true)}><Plus size={14} /> Add supplier</button>}{(isOwner || isBranchManager) && <button className="purchase-add-button" type="button" onClick={openNewPurchase} disabled={catalogLoading || medicines.length === 0 || branchLoading || !branchId}><Plus size={16} /> New purchase</button>}</div>
      </div>

      {message && <div className="purchase-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}
      {catalogError && <p className="purchase-form-error" role="alert">{catalogError}</p>}
      {branchError && <p className="purchase-form-error" role="alert">{branchError}</p>}

      <section className="purchase-summary" aria-label="Purchase summary">
        <article><span className="purchase-summary-icon purchase-summary-icon--orders"><ShoppingCart size={17} /></span><div><small>Total orders</small><strong>{visiblePurchases.length}</strong></div><span className="purchase-summary-note">{isBranchManager ? branchName : 'All branches'}</span></article>
        {!isInventoryStaff && <article><span className="purchase-summary-icon purchase-summary-icon--spent"><CircleDollarSign size={17} /></span><div><small>Completed spend</small><strong>{formatETB(totalSpent)}</strong></div><span className="purchase-summary-note">Received orders</span></article>}
        <article><span className="purchase-summary-icon purchase-summary-icon--pending"><Clock3 size={17} /></span><div><small>{isInventoryStaff ? 'Awaiting delivery' : 'Pending delivery'}</small><strong>{visiblePurchases.filter((purchase) => purchase.status === 'Pending').length}</strong></div><span className="purchase-summary-note">{isInventoryStaff ? 'Approved orders' : 'Awaiting receipt'}</span></article>
      </section>

      <section className="purchase-table-panel" aria-label="Purchase register">
        <div className="purchase-table-heading"><div><h2>Purchase register</h2><p>{filteredPurchases.length} of {visiblePurchases.length} orders</p></div><div className="purchase-controls">
          <label className="purchase-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search purchases" aria-label="Search purchases" /></label>
          <label className="purchase-filter"><SlidersHorizontal size={14} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter purchases by status"><option>All statuses</option><option>Awaiting approval</option><option>Completed</option><option>Pending</option><option>Cancelled</option></select><ChevronDown size={13} /></label>
        </div></div>

        <div className="purchase-table-scroll"><table className="purchase-table"><thead><tr><th scope="col">Purchase date</th><th scope="col">Reference</th><th scope="col">Supplier</th>{isInventoryStaff && <th scope="col">Branch</th>}<th scope="col">Items</th>{!isInventoryStaff && <th scope="col">Total</th>}<th scope="col">Status</th><th scope="col" className="purchase-actions-heading">Actions</th></tr></thead><tbody>
          {filteredPurchases.map((purchase) => <tr key={purchase.id}><td><span className="purchase-date-cell"><CalendarDays size={13} />{displayDate(purchase.purchaseDate)}</span></td><td><code>{purchase.reference}</code></td><td><span className="purchase-supplier-cell"><span><Building2 size={14} /></span><b>{purchase.supplier}</b></span></td>{isInventoryStaff && <td>{purchase.branch ?? 'Unknown branch'}</td>}<td>{purchase.items.length} {purchase.items.length === 1 ? 'item' : 'items'}{isInventoryStaff && <small className="purchase-table-received">{remainingQuantity(purchase)} units remaining</small>}</td>{!isInventoryStaff && <td className="purchase-total-cell">{formatETB(purchaseTotal(purchase))}</td>}<td><span className={`purchase-status purchase-status--${purchase.status.toLowerCase().replaceAll(' ', '-')}`}><i />{purchase.status}</span></td><td><div className="purchase-row-actions"><button type="button" className="purchase-view-button" aria-label={`View ${purchase.reference} details`} onClick={() => setSelectedPurchase(purchase)}><Eye size={14} /> Details</button>{isInventoryStaff && purchase.status === 'Pending' && remainingQuantity(purchase) > 0 && onNavigateReceiving && <button type="button" className="purchase-view-button" onClick={() => onNavigateReceiving(purchase)}><ArrowDownToLine size={14} /> Receive</button>}</div></td></tr>)}
          {filteredPurchases.length === 0 && <tr><td className="purchase-empty" colSpan={7}>No purchases match your filters.</td></tr>}
        </tbody></table></div>
        <footer className="purchase-table-footer"><span>Showing <b>{filteredPurchases.length}</b> of <b>{visiblePurchases.length}</b> purchases</span>{!isInventoryStaff && <span>Totals shown in ETB</span>}</footer>
      </section>

      {isEditorOpen && <div className="purchase-modal-backdrop" role="presentation"><section className="purchase-editor-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-editor-title"><header><span className="purchase-editor-icon"><ShoppingCart size={18} /></span><div><h2 id="purchase-editor-title">New purchase</h2><p>Create a supplier order with one or more items.</p></div><button type="button" className="purchase-modal-close" aria-label="Close dialog" onClick={() => setIsEditorOpen(false)}><X size={18} /></button></header>
        <form onSubmit={savePurchase}>
          <div className="purchase-form-grid"><div><label htmlFor="purchase-supplier">Supplier</label><select id="purchase-supplier" value={supplier} onChange={(event) => setSupplier(event.target.value)}><option value="">Select supplier</option>{suppliers.map((item) => <option key={item}>{item}</option>)}</select></div>{isOwner && <div><label htmlFor="purchase-branch">Branch</label><select id="purchase-branch" value={selectedBranchId} onChange={(event) => setSelectedBranchId(event.target.value)}><option value="">Select branch</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>}<div><label htmlFor="purchase-date">Purchase date</label><input id="purchase-date" type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} /></div><div><label htmlFor="purchase-expected">Expected delivery</label><input id="purchase-expected" type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} /></div></div>
          <div className="purchase-lines-heading"><div><h3>Order items</h3><p>{lines.length} {lines.length === 1 ? 'line' : 'lines'}</p></div><button type="button" className="purchase-add-line" onClick={addLine}><Plus size={13} /> Add item</button></div>
          <div className="purchase-lines-scroll"><table className="purchase-lines-table"><thead><tr><th>Medicine</th><th>Quantity</th><th>Unit cost</th><th>Total</th><th aria-label="Actions" /></tr></thead><tbody>{lines.map((line) => <tr key={line.id}><td><select aria-label="Medicine" value={line.medicine} onChange={(event) => updateLine(line.id, { medicine: event.target.value })}>{medicines.map((item) => <option key={item}>{item}</option>)}</select></td><td><input aria-label="Quantity" type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} /></td><td><input aria-label="Unit cost" type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => updateLine(line.id, { unitCost: event.target.value })} /></td><td className="purchase-line-total">{formatETB((Number(line.quantity) || 0) * (Number(line.unitCost) || 0))}</td><td><button className="purchase-remove-line" type="button" aria-label="Remove item" onClick={() => removeLine(line.id)} disabled={lines.length === 1}><Trash2 size={13} /></button></td></tr>)}</tbody></table></div>
          <label className="purchase-notes"><span>Notes <small>Optional</small></span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Delivery instructions or order notes..." /></label>
          {formError && <p className="purchase-form-error" role="alert">{formError}</p>}
          <div className="purchase-modal-footer"><span>Order total <b>{formatETB(draftTotal)}</b></span><div><button type="button" className="purchase-cancel-button" onClick={() => setIsEditorOpen(false)}>Cancel</button><button type="submit" className="purchase-save-button"><Check size={14} /> Create purchase</button></div></div>
        </form>
      </section></div>}

      {selectedPurchase && <div className="purchase-modal-backdrop" role="presentation"><section className="purchase-detail-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-detail-title"><header><span className="purchase-editor-icon"><FileText size={18} /></span><div><h2 id="purchase-detail-title">Purchase details</h2><p>{selectedPurchase.reference} · {selectedPurchase.supplier}</p></div><button type="button" className="purchase-modal-close" aria-label="Close details" onClick={() => setSelectedPurchase(null)}><X size={18} /></button></header>
        <div className="purchase-detail-meta">{isInventoryStaff && <div><small>Branch</small><b>{selectedPurchase.branch ?? 'Unknown branch'}</b></div>}<div><small>Purchase date</small><b>{displayDate(selectedPurchase.purchaseDate)}</b></div><div><small>Expected delivery</small><b>{displayDate(selectedPurchase.expectedDate)}</b></div><div><small>Status</small><span className={`purchase-status purchase-status--${selectedPurchase.status.toLowerCase().replaceAll(' ', '-')}`}><i />{selectedPurchase.status}</span></div></div>
        <div className="purchase-detail-lines">
          <h3>Order items</h3>
          <table>
            <thead><tr><th>Medicine</th><th>Qty</th><th>{isInventoryStaff ? 'Received' : 'Unit cost'}</th><th>{isInventoryStaff ? 'Remaining' : 'Total'}</th></tr></thead>
            <tbody>{selectedPurchase.items.map((item) => (
              <tr key={item.id}>
                <td>{item.medicine}</td>
                <td>{item.quantity}</td>
                <td>{isInventoryStaff ? receivedQuantity(selectedPurchase, item) : formatETB(item.unitCost)}</td>
                <td>{isInventoryStaff ? Math.max(0, item.quantity - receivedQuantity(selectedPurchase, item)) : formatETB(item.quantity * item.unitCost)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {selectedPurchase.notes && <p className="purchase-detail-note"><b>Notes</b>{selectedPurchase.notes}</p>}
        {!isInventoryStaff && <div className="purchase-detail-total"><span>Order total</span><strong>{formatETB(purchaseTotal(selectedPurchase))}</strong></div>}
        <div className="purchase-modal-actions"><button type="button" className="purchase-cancel-button" onClick={() => setSelectedPurchase(null)}>Close</button>{isOwner && selectedPurchase.status === 'Awaiting approval' && <><button type="button" className="purchase-cancel-button" onClick={() => changePurchaseStatus(selectedPurchase, 'Cancelled')}><X size={14} /> Reject request</button><button type="button" className="purchase-save-button" onClick={() => changePurchaseStatus(selectedPurchase, 'Pending')}><Check size={14} /> Approve request</button></>}{isInventoryStaff && selectedPurchase.status === 'Pending' && remainingQuantity(selectedPurchase) > 0 && onNavigateReceiving && <button type="button" className="purchase-save-button" onClick={() => onNavigateReceiving(selectedPurchase)}><ArrowDownToLine size={14} /> Receive delivery</button>}</div>
      </section></div>}
      {isSupplierEditorOpen && <SupplierManagement
        dialogOnly
        onClose={() => setIsSupplierEditorOpen(false)}
        onNavigateHome={() => setIsSupplierEditorOpen(false)}
        onNavigatePurchases={() => setIsSupplierEditorOpen(false)}
        onSuppliersChanged={updateSupplierOptions}
      />}
    </section>
  )
}

export default PurchaseManagement
