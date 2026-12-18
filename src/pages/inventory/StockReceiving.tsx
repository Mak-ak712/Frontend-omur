import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Building2, CalendarDays, Check, ChevronDown, CircleAlert, ClipboardCheck, PackagePlus, Plus, SlidersHorizontal, Trash2, Truck, X } from 'lucide-react'
import './StockReceiving.css'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import { getInventorySnapshot, saveInventoryAdjustment, saveInventoryReceipt } from '../../api/inventory.ts'
import {
  type PharmacyBatch,
  type StockMovement,
} from '../../storage/pharmacyInventory.ts'
import { getCatalogSnapshot } from '../../api/catalog.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { addCalendarDays, dateKeyInTimeZone } from '../../utils/dateTime.ts'
import { listPurchases, listSuppliers, type ApiPurchase, type ApiPurchaseItem } from '../../api/procurement.ts'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'

interface StockLine {
  id: number
  medicineId: string
  purchaseLineId?: number
  quantity: string
  batchNumber: string
  manufacturingDate: string
  expiryDate: string
  reason: string
}

type StockMode = 'Receive stock' | 'Stock adjustment'
type AdjustmentDirection = 'Increase' | 'Decrease'

const today = (timeZone: string) => dateKeyInTimeZone(new Date(), timeZone)
const dateInFuture = (days: number, timeZone: string) => addCalendarDays(today(timeZone), days)

const adjustmentReasons = ['Stock count', 'Damaged goods', 'Expired items', 'Missing stock', 'Return to supplier', 'Other']

interface StockReceivingProps {
  onNavigateBack: () => void
  initialMode?: StockMode
  purchaseId?: number
}

function StockReceiving({ onNavigateBack, initialMode = 'Receive stock', purchaseId }: StockReceivingProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canWorkAcrossBranches = isOwner || isSharedInventoryStaff
  const branchDirectory = useCompanyBranches()
  const branches = branchDirectory.map((item) => item.name)
  const assignedBranch = branchDirectory.find((item) => item.id === user?.branchId)
  const [purchaseOrder, setPurchaseOrder] = useState<PurchaseRecord | undefined>()
  const initialPurchaseLines = purchaseOrder?.items
    .map((item) => ({ ...item, outstanding: item.quantity - (item.receivedQuantity ?? 0) }))
    .filter((item) => item.outstanding > 0)
  const [mode, setMode] = useState<StockMode>(purchaseOrder ? 'Receive stock' : initialMode)
  const [direction, setDirection] = useState<AdjustmentDirection>('Decrease')
  const [catalogMedicines, setCatalogMedicines] = useState<string[]>([])
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [supplier, setSupplier] = useState(purchaseOrder?.supplier ?? '')
  const [branch, setBranch] = useState(canWorkAcrossBranches
    ? branchDirectory.find((item) => item.id === (purchaseOrder?.branchId ?? 'main'))?.name ?? branches[0] ?? ''
    : assignedBranch?.name ?? '')
  const [transactionDate, setTransactionDate] = useState(today(timeZone))
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<StockLine[]>(() => initialPurchaseLines?.length
    ? initialPurchaseLines.map((item) => ({
      id: item.id,
      purchaseLineId: item.id,
      medicineId: item.medicine,
      quantity: String(item.outstanding),
      batchNumber: '',
      manufacturingDate: '',
      expiryDate: dateInFuture(365, timeZone),
      reason: 'Stock count',
    }))
    : [{
      id: 1,
      medicineId: '',
      quantity: purchaseOrder || initialMode === 'Stock adjustment' ? '' : '100',
      batchNumber: purchaseOrder || initialMode === 'Stock adjustment' ? '' : 'B004',
      manufacturingDate: '',
      expiryDate: dateInFuture(365, timeZone),
      reason: 'Stock count',
    }])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      getInventorySnapshot(),
      getCatalogSnapshot(),
      listSuppliers(),
      purchaseId === undefined ? Promise.resolve(null) : listPurchases(),
    ])
      .then(([inventory, catalog, supplierRecords, purchases]) => {
        if (!active) return
        setBatches(inventory.batches)
        setMovements(inventory.movements)
        const medicineNames = catalog.medicines.map((item) => item.name)
        setCatalogMedicines(medicineNames)
        setSuppliers(supplierRecords.filter((item) => item.status === 'Active').map((item) => item.name))
        if (purchaseId === undefined && branchDirectory.length > 0) {
          const defaultBranch = canWorkAcrossBranches
            ? branchDirectory.find((item) => item.id === 'main')?.name ?? branchDirectory[0]?.name
            : assignedBranch?.name
          setBranch((current) => current || defaultBranch || '')
        }
        if (purchaseId === undefined && initialMode === 'Receive stock' && medicineNames.length > 0) {
          setLines((current) => current.map((line) => line.medicineId ? line : { ...line, medicineId: medicineNames[0] }))
        }
        if (purchases) {
          const apiPurchase = purchases.find((purchase: ApiPurchase) =>
            Number(String(purchase.reference).split('-').at(-1)) === purchaseId,
          )
          if (!apiPurchase) {
            setError('This purchase order could not be found.')
            return
          }
          const converted: PurchaseRecord = {
            id: purchaseId ?? 0,
            reference: apiPurchase.reference,
            branchId: apiPurchase.branchId,
            branch: apiPurchase.branch,
            purchaseDate: apiPurchase.purchaseDate,
            expectedDate: apiPurchase.expectedDate,
            supplier: apiPurchase.supplier,
            status: apiPurchase.status,
            items: apiPurchase.items.map((item: ApiPurchaseItem, index: number) => ({
              id: index + 1,
              medicine: item.medicine,
              quantity: item.quantity,
              unitCost: item.unitCost,
              receivedQuantity: item.receivedQuantity,
            })),
            notes: apiPurchase.notes,
          }
          if (converted.status !== 'Pending') {
            setError('This purchase order is no longer awaiting delivery.')
            return
          }
          const outstandingItems = converted.items
            .map((item) => ({ ...item, outstanding: item.quantity - (item.receivedQuantity ?? 0) }))
            .filter((item) => item.outstanding > 0)
          if (outstandingItems.length === 0) {
            setError('All quantities on this purchase order have already been received.')
            return
          }
          setPurchaseOrder(converted)
          setSupplier(converted.supplier)
          setMode('Receive stock')
          setBranch(converted.branch ?? branchDirectory.find((item) => item.id === converted.branchId)?.name ?? '')
          setSuppliers((current) => current.includes(converted.supplier) ? current : [...current, converted.supplier])
          setLines(outstandingItems
            .map((item) => ({
              id: item.id,
              purchaseLineId: item.id,
              medicineId: item.medicine,
              quantity: String(item.outstanding),
              batchNumber: '',
              manufacturingDate: '',
              expiryDate: dateInFuture(365, timeZone),
              reason: 'Stock count',
            })))
        }
      })
      .catch((loadError: unknown) => {
        console.error('Could not load stock receiving data.', loadError)
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load inventory data.')
      })
    return () => { active = false }
  }, [assignedBranch?.name, branchDirectory, canWorkAcrossBranches, initialMode, purchaseId, timeZone, user?.branchId])

  const visibleBatches = canWorkAcrossBranches ? batches : batches.filter((item) => item.branchId === user?.branchId)
  const visibleMovements = canWorkAcrossBranches ? movements : movements.filter((item) => item.branchId === user?.branchId)
  const branchBatches = visibleBatches.filter((item) => item.branch === branch)
  const combinedMedicineTotals = [...visibleBatches.reduce((totals, item) => {
    if (item.expiryDate >= today(timeZone)) {
      totals.set(item.medicine, (totals.get(item.medicine) ?? 0) + item.quantity)
    }
    return totals
  }, new Map<string, number>())]

  const totalQuantity = lines.reduce((total, line) => total + (Number(line.quantity) || 0), 0)
  const availableCount = combinedMedicineTotals.filter(([, qty]) => qty > 0).length
  const lowCount = combinedMedicineTotals.filter(([, qty]) => qty > 0 && qty <= 150).length

  const updateLine = (id: number, patch: Partial<StockLine>) => {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...patch } : line))
  }

  const addLine = () => setLines((current) => [...current, { id: Date.now(), medicineId: '', quantity: '', batchNumber: '', manufacturingDate: '', expiryDate: dateInFuture(365, timeZone), reason: 'Stock count' }])
  const removeLine = (id: number) => setLines((current) => current.length > 1 ? current.filter((line) => line.id !== id) : current)

  const changeMode = (nextMode: StockMode) => {
    setMode(nextMode)
    setError('')
    setMessage('')
    setLines([{ id: Date.now(), medicineId: '', quantity: '', batchNumber: '', manufacturingDate: '', expiryDate: dateInFuture(365, timeZone), reason: 'Stock count' }])
  }

  const saveTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const currentPurchase = purchaseOrder
    if (purchaseId !== undefined && (!currentPurchase || currentPurchase.status !== 'Pending')) {
      setError('This purchase order is no longer awaiting delivery.')
      return
    }
    if (mode === 'Receive stock' && !supplier) {
      setError('Choose a supplier before saving the receipt.')
      return
    }
    if (!transactionDate || lines.some((line) => !line.medicineId || !line.quantity)) {
      setError('Choose a medicine or batch and enter a quantity for every line.')
      return
    }
    if (lines.some((line) => !Number.isInteger(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setError('Quantities must be whole numbers greater than zero.')
      return
    }
    if (mode === 'Receive stock' && lines.some((line) => !line.batchNumber.trim() || !line.manufacturingDate || !line.expiryDate)) {
      setError('Enter a batch number, manufacturing date, and expiry date for each received item.')
      return
    }
    if (mode === 'Receive stock' && lines.some((line) => line.manufacturingDate > line.expiryDate)) {
      setError('A batch manufacturing date cannot be after its expiry date.')
      return
    }
    if (mode === 'Receive stock' && new Set(lines.map((line) => `${line.medicineId}:${line.batchNumber.trim()}`)).size !== lines.length) {
      setError('Use one line per medicine batch in each receipt.')
      return
    }
    if (currentPurchase && lines.some((line) => {
      const orderLine = currentPurchase.items.find((item) => item.id === line.purchaseLineId && item.medicine === line.medicineId)
      return !orderLine || Number(line.quantity) > orderLine.quantity - (orderLine.receivedQuantity ?? 0)
    })) {
      setError('Received quantities cannot exceed the remaining quantities on the purchase order.')
      return
    }

    const purchaseBranchId = currentPurchase?.branchId ?? 'main'
    const targetBranch = currentPurchase
      ? branchDirectory.find((item) => item.id === purchaseBranchId)
      : canWorkAcrossBranches
        ? branchDirectory.find((item) => item.name === branch) ?? branchDirectory[0]
        : assignedBranch
    if (!targetBranch) {
      setError('Your account is not assigned to a branch.')
      return
    }
    if (!canWorkAcrossBranches && targetBranch.id !== user?.branchId) {
      setError('You can only receive stock for your assigned branch.')
      return
    }
    if (mode === 'Receive stock') {
      for (const line of lines) {
        const existingBatch = batches.find((item) =>
          item.branchId === targetBranch.id && item.medicine === line.medicineId && item.batchNumber === line.batchNumber.trim(),
        )
        if (existingBatch && (existingBatch.expiryDate !== line.expiryDate ||
          (existingBatch.manufacturingDate && existingBatch.manufacturingDate !== line.manufacturingDate))) {
          setError(`Batch ${line.batchNumber} already exists at ${targetBranch.name} with different manufacturing or expiry dates.`)
          return
        }
      }
    } else {
      if (new Set(lines.map((line) => line.medicineId)).size !== lines.length) {
        setError('Use one line per batch in each adjustment.')
        return
      }
      for (const line of lines) {
        const batch = batches.find((item) => item.id === line.medicineId && item.branchId === targetBranch.id)
        if (!batch) {
          setError('Select a valid branch batch for each adjustment line.')
          return
        }
        if (direction === 'Decrease' && batch.quantity - Number(line.quantity) < 0) {
          setError(`${batch.medicine} (${batch.batchNumber}) does not have enough stock for that adjustment.`)
          return
        }
      }
    }

    try {
      if (mode === 'Receive stock') {
        await saveInventoryReceipt({
          branchId: targetBranch.id,
          supplier,
          transactionDate,
          notes: notes.trim(),
          ...(currentPurchase ? { reference: currentPurchase.reference } : {}),
          lines: lines.map((line) => ({
            medicine: line.medicineId,
            batchNumber: line.batchNumber.trim(),
            manufacturingDate: line.manufacturingDate,
            expiryDate: line.expiryDate,
            quantity: Number(line.quantity),
          })),
        })
      } else {
        await saveInventoryAdjustment({
          branchId: targetBranch.id,
          direction,
          notes: notes.trim(),
          lines: lines.map((line) => ({
            batchId: line.medicineId,
            quantity: Number(line.quantity),
            reason: line.reason,
          })),
        })
      }
      const inventory = await getInventorySnapshot()
      setBatches(inventory.batches)
      setMovements(inventory.movements)
    } catch (saveError) {
      console.error('Could not save inventory transaction.', saveError)
      setError(saveError instanceof Error ? saveError.message : 'Could not save this inventory transaction.')
      return
    }

    if (currentPurchase) {
      const purchases = await listPurchases()
      const refreshed = purchases.find((purchase) =>
        purchase.reference === currentPurchase.reference,
      )
      if (refreshed) {
        setPurchaseOrder({
          ...currentPurchase,
          status: refreshed.status,
          items: refreshed.items.map((item, index) => ({
            id: index + 1,
            medicine: item.medicine,
            quantity: item.quantity,
            unitCost: item.unitCost,
            receivedQuantity: item.receivedQuantity,
          })),
        })
      }
    }
    setMessage(mode === 'Receive stock'
      ? currentPurchase
        ? `${currentPurchase.reference} receipt recorded for ${targetBranch.name}.`
        : `Stock receipt saved for ${targetBranch.name} (${supplier}).`
      : isOwner
        ? `Stock adjustment saved for ${targetBranch.name}.`
        : `Stock adjustment request submitted for Owner review at ${targetBranch.name}.`)
    setError('')
    setNotes('')
    setSupplier('')
    setLines([{ id: Date.now(), medicineId: '', quantity: '', batchNumber: '', manufacturingDate: '', expiryDate: dateInFuture(365, timeZone), reason: 'Stock count' }])
  }

  return (
    <section className="stock-receiving-page" aria-labelledby="stock-receiving-title">
      <div className="stock-page-heading">
        <div>
          <div className="breadcrumbs"><span>Inventory</span><span>/</span><b>Stock Receiving &amp; Adjustment</b></div>
          <h1 id="stock-receiving-title">{purchaseOrder ? `Receive ${purchaseOrder.reference}` : 'Stock Receiving &amp; Adjustment'}</h1>
          <p>{purchaseOrder ? `Record delivered batches for ${purchaseOrder.supplier}. Outstanding quantities only.` : canWorkAcrossBranches ? 'Receive new stock or record branch inventory adjustments across all locations.' : `Receive stock or submit adjustment requests for ${assignedBranch?.name ?? 'your branch'}.`}</p>
        </div>
        <button className="stock-back-button" type="button" onClick={onNavigateBack}><ArrowLeft size={15} />{purchaseId === undefined ? 'Categories & batches' : 'Purchase orders'}</button>
      </div>

      {message && <div className="stock-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="stock-summary" aria-label="Inventory summary">
        <article><span className="stock-summary-icon stock-summary-icon--items"><PackagePlus size={17} /></span><div><small>Catalog items</small><strong>{catalogMedicines.length}</strong></div></article>
        <article><span className="stock-summary-icon stock-summary-icon--available"><ClipboardCheck size={17} /></span><div><small>Medicines in stock</small><strong>{availableCount}</strong></div></article>
        <article><span className="stock-summary-icon stock-summary-icon--low"><CircleAlert size={17} /></span><div><small>Low combined stock</small><strong>{lowCount}</strong></div></article>
      </section>

      <div className="stock-layout">
        <section className="stock-form-panel">
          {!purchaseId && <div className="stock-mode-tabs" role="tablist" aria-label="Stock transaction type">
            <button type="button" role="tab" aria-selected={mode === 'Receive stock'} className={mode === 'Receive stock' ? 'stock-mode-tab stock-mode-tab--active' : 'stock-mode-tab'} onClick={() => changeMode('Receive stock')}><ArrowDownToLine size={15} /> Receive stock</button>
            <button type="button" role="tab" aria-selected={mode === 'Stock adjustment'} className={mode === 'Stock adjustment' ? 'stock-mode-tab stock-mode-tab--active' : 'stock-mode-tab'} onClick={() => changeMode('Stock adjustment')}><SlidersHorizontal size={15} /> Stock adjustment</button>
          </div>}

          <form onSubmit={saveTransaction}>
            <div className="stock-meta-grid">
              {mode === 'Receive stock' && (
                <label className="stock-field"><span>Supplier <i>*</i></span><span className="stock-select-wrap"><Truck size={15} />{purchaseId ? <span>{supplier || 'Purchase order supplier'}</span> : <select value={supplier} onChange={(event) => setSupplier(event.target.value)}><option value="">Select supplier</option>{suppliers.map((item) => <option key={item}>{item}</option>)}</select>}<ChevronDown size={14} /></span></label>
              )}
              <label className="stock-field"><span>Branch <i>*</i></span><span className="stock-select-wrap"><Building2 size={15} />{purchaseOrder ? <span>{branchDirectory.find((item) => item.id === purchaseOrder.branchId)?.name ?? branch}</span> : canWorkAcrossBranches ? <select value={branch} onChange={(event) => { setBranch(event.target.value); if (mode === 'Stock adjustment') setLines([{ id: Date.now(), medicineId: '', quantity: '', batchNumber: '', manufacturingDate: '', expiryDate: dateInFuture(365, timeZone), reason: 'Stock count' }]) }}>{branches.map((item) => <option key={item}>{item}</option>)}</select> : <span>{assignedBranch?.name ?? 'Assigned branch'}</span>}<ChevronDown size={14} /></span></label>
              <label className="stock-field"><span>{mode === 'Receive stock' ? 'Receipt date' : 'Adjustment date'} <i>*</i></span><span className="stock-input-wrap"><CalendarDays size={15} /><input type="date" value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} /></span></label>
            </div>

            {mode === 'Stock adjustment' && <div className="stock-direction-row"><span>Adjustment type</span><div className="stock-direction-control" role="group" aria-label="Adjustment direction"><button type="button" aria-pressed={direction === 'Increase'} className={direction === 'Increase' ? 'stock-direction-button stock-direction-button--increase-selected' : 'stock-direction-button'} onClick={() => setDirection('Increase')}><Plus size={13} /> Increase</button><button type="button" aria-pressed={direction === 'Decrease'} className={direction === 'Decrease' ? 'stock-direction-button stock-direction-button--decrease-selected' : 'stock-direction-button'} onClick={() => setDirection('Decrease')}><ArrowUpFromLine size={13} /> Decrease</button></div></div>}

            <div className="stock-lines-heading"><div><h2>{mode === 'Receive stock' ? 'Items to receive' : 'Batches to adjust'}</h2><p>{lines.length} {lines.length === 1 ? 'line item' : 'line items'}</p></div>{purchaseId === undefined && <button type="button" className="stock-add-line" onClick={addLine}><Plus size={14} /> Add item</button>}</div>

            <div className="stock-lines-scroll">
              <table className="stock-lines-table">
                {mode === 'Receive stock' ? (
                  <>
                    <thead><tr><th>Medicine</th><th>Batch no.</th><th>Manufactured</th><th>Expiry date</th><th>Qty received</th><th aria-label="Actions" /></tr></thead>
                    <tbody>{lines.map((line) => <tr key={line.id}><td><select className="stock-line-select" aria-label="Medicine" value={line.medicineId} onChange={(event) => updateLine(line.id, { medicineId: event.target.value })}><option value="">Select medicine</option>{catalogMedicines.map((item) => <option key={item} value={item}>{item}</option>)}</select></td><td><input aria-label="Batch number" value={line.batchNumber} onChange={(event) => updateLine(line.id, { batchNumber: event.target.value })} placeholder="e.g. B005" /></td><td><input aria-label="Batch manufacturing date" type="date" value={line.manufacturingDate} max={line.expiryDate} onChange={(event) => updateLine(line.id, { manufacturingDate: event.target.value })} /></td><td><input aria-label="Batch expiry date" type="date" value={line.expiryDate} min={line.manufacturingDate} onChange={(event) => updateLine(line.id, { expiryDate: event.target.value })} /></td><td><input aria-label="Quantity received" type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} placeholder="0" /></td><td><button className="stock-remove-line" type="button" aria-label="Remove item" onClick={() => removeLine(line.id)} disabled={lines.length === 1}><Trash2 size={14} /></button></td></tr>)}</tbody>
                  </>
                ) : (
                  <>
                    <thead><tr><th>Branch batch</th><th>On hand</th><th>Quantity</th><th>Reason</th><th aria-label="Actions" /></tr></thead>
                    <tbody>{lines.map((line) => {
                      const selected = branchBatches.find((item) => item.id === line.medicineId)
                      return <tr key={line.id}><td><select className="stock-line-select" aria-label="Branch batch" value={line.medicineId} onChange={(event) => updateLine(line.id, { medicineId: event.target.value })}><option value="">Select batch</option>{branchBatches.map((item) => <option key={item.id} value={item.id}>{item.medicine} · {item.batchNumber}</option>)}</select></td><td><span className="stock-on-hand">{selected?.quantity ?? '--'} <small>units</small></span></td><td><input aria-label="Adjustment quantity" type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} placeholder="0" /></td><td><select aria-label="Adjustment reason" className="stock-reason-select" value={line.reason} onChange={(event) => updateLine(line.id, { reason: event.target.value })}>{adjustmentReasons.map((reason) => <option key={reason}>{reason}</option>)}</select></td><td><button className="stock-remove-line" type="button" aria-label="Remove item" onClick={() => removeLine(line.id)} disabled={lines.length === 1}><Trash2 size={14} /></button></td></tr>
                    })}</tbody>
                  </>
                )}
              </table>
            </div>

            <label className="stock-notes-field"><span>Notes <small>Optional</small></span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={mode === 'Receive stock' ? 'Add invoice number or delivery notes...' : 'Add context for this adjustment...'} /></label>
            {error && <p className="stock-form-error" role="alert">{error}</p>}
            <div className="stock-form-footer"><span><b>{totalQuantity}</b> total units {mode === 'Receive stock' ? 'to receive' : `${direction.toLowerCase()}d`}</span><button type="submit" className="stock-save-button"><Check size={15} /> {mode === 'Receive stock' ? 'Save receipt' : isOwner ? 'Save adjustment' : 'Submit for approval'}</button></div>
          </form>
        </section>

        <aside className="stock-aside">
          <section className="stock-onhand-panel"><header><span><PackagePlus size={15} /></span><div><h2>Stock on hand</h2><p>{branch} batches</p></div></header><ul>{branchBatches.slice(0, 6).map((item) => <li key={item.id}><span><b>{item.medicine}</b><small>{item.batchNumber} · {item.quantity <= 50 ? 'Low quantity' : 'Available'}</small></span><strong>{item.quantity}<small> units</small></strong></li>)}</ul><div className="stock-aside-foot">Updated when a transaction is saved</div></section>
          <section className="stock-activity-panel"><header><h2>Recent activity</h2><span>{visibleMovements.length}</span></header>{visibleMovements.length > 0 ? <ul>{visibleMovements.slice(0, 4).map((movement) => <li key={movement.id}><span className={movement.direction === 'Incoming' ? 'activity-icon activity-icon--in' : 'activity-icon activity-icon--adjust'}>{movement.direction === 'Incoming' ? <ArrowDownToLine size={13} /> : <SlidersHorizontal size={13} />}</span><span className="activity-copy"><b>{movement.medicine}</b><small>{movement.branch} · {movement.kind} · {movement.batchNumber}</small></span><strong className={movement.direction === 'Incoming' ? 'activity-quantity--plus' : 'activity-quantity--minus'}>{movement.direction === 'Incoming' ? '+' : '-'}{movement.quantity}</strong></li>)}</ul> : <p className="stock-empty-activity">Your saved receipts and adjustments will appear here.</p>}</section>
        </aside>
      </div>
    </section>
  )
}

export default StockReceiving
