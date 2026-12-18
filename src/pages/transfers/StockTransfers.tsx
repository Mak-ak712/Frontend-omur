import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownToLine, ArrowRightLeft, ArrowUpRight, Building2, Check, ChevronDown, CircleCheck, ClipboardList, Package, Plus, Search, SlidersHorizontal, Truck, X } from 'lucide-react'
import './StockTransfers.css'
import { useAuth } from '../../context/AuthContext.tsx'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import {
  type PharmacyBatch,
  type StockTransferRecord,
} from '../../storage/pharmacyInventory.ts'
import { createStockTransfer, listStockTransfers, updateStockTransferStatus, type ApiStockTransfer } from '../../api/transfers.ts'
import { getInventorySnapshot } from '../../api/inventory.ts'
import { getCatalogSnapshot } from '../../api/catalog.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatDateOnly } from '../../utils/dateTime.ts'

interface StockTransfersProps {
  onNavigateHome: () => void
}

function StockTransfers({ onNavigateHome }: StockTransfersProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const branchDirectory = useCompanyBranches()
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canWorkAcrossBranches = isOwner || isSharedInventoryStaff
  const assignedBranch = branchDirectory.find((branch) => branch.id === user?.branchId)
  const availableBranches = canWorkAcrossBranches ? branchDirectory : assignedBranch ? branchDirectory.filter((branch) => branch.id === assignedBranch.id) : []
  const branches = branchDirectory.map((item) => item.name)
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([])
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [catalogMedicines, setCatalogMedicines] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [selectedTransfer, setSelectedTransfer] = useState<StockTransferRecord | null>(null)
  const [from, setFrom] = useState(() => canWorkAcrossBranches ? branches[0] ?? '' : branches.find((name) => name !== assignedBranch?.name) ?? '')
  const [to, setTo] = useState(() => canWorkAcrossBranches ? branches[1] ?? '' : assignedBranch?.name ?? '')
  const [transferDirection, setTransferDirection] = useState<'Incoming' | 'Outgoing'>('Incoming')
  const [medicine, setMedicine] = useState('')
  const [quantity, setQuantity] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [todayTimestamp] = useState(() => Date.now())
  const todayIso = dateKeyInTimeZone(todayTimestamp, timeZone)

  useEffect(() => {
    let active = true
    Promise.all([listStockTransfers(), getInventorySnapshot(), getCatalogSnapshot()])
      .then(([records, inventory, catalog]) => {
        if (!active) return
        setBatches(inventory.batches)
        const medicineNames = catalog.medicines.map((item) => item.name)
        setCatalogMedicines(medicineNames)
        setMedicine((current) => current || medicineNames[0] || '')
        setTransfers(records.map((transfer: ApiStockTransfer): StockTransferRecord => ({
          id: Number(String(transfer.reference).split('-').at(-1)) || 0,
          reference: transfer.reference,
          medicine: transfer.medicine,
          from: transfer.from,
          to: transfer.to,
          quantity: transfer.quantity,
          date: transfer.date,
          status: transfer.status,
          notes: transfer.notes,
        })))
      })
      .catch((error: unknown) => {
        if (active) setError(error instanceof Error ? error.message : 'Could not load stock transfers.')
      })
    return () => { active = false }
  }, [])

  const stockByMedicineAndBranch = (medicineName: string, targetBranchName: string) =>
    batches
      .filter((batch) => batch.branch === targetBranchName && batch.medicine === medicineName && batch.expiryDate >= todayIso)
      .reduce((sum, batch) => sum + batch.quantity, 0)

  const visibleTransfers = canWorkAcrossBranches ? transfers : transfers.filter((transfer) => transfer.to === assignedBranch?.name || transfer.from === assignedBranch?.name)
  const visibleBranches = availableBranches.map((item) => item.name)
  const pendingCount = visibleTransfers.filter((transfer) => transfer.status === 'Pending').length
  const approvedCount = visibleTransfers.filter((transfer) => transfer.status === 'Approved').length
  const completedCount = visibleTransfers.filter((transfer) => transfer.status === 'Completed').length
  const filteredTransfers = visibleTransfers.filter((transfer) => {
    const matchesQuery = `${transfer.reference} ${transfer.medicine} ${transfer.from} ${transfer.to}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesStatus = statusFilter === 'All statuses' || transfer.status === statusFilter
    return matchesQuery && matchesStatus
  })
  const openNewTransfer = () => {
    setTransferDirection('Incoming')
    setFrom(canWorkAcrossBranches ? branches[0] ?? '' : branches.find((name) => name !== assignedBranch?.name) ?? '')
    setTo(canWorkAcrossBranches ? branches[1] ?? '' : assignedBranch?.name ?? '')
    setMedicine(catalogMedicines[0] ?? '')
    setQuantity('')
    setNotes('')
    setError('')
    setIsEditorOpen(true)
  }

  const createTransfer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const amount = Number(quantity)
    const sourceBranch = canWorkAcrossBranches ? from : transferDirection === 'Incoming' ? from : assignedBranch?.name
    const targetBranch = canWorkAcrossBranches ? to : transferDirection === 'Incoming' ? assignedBranch?.name : to
    if (!sourceBranch || !targetBranch) {
      setError('A source and destination branch are required.')
      return
    }
    if (sourceBranch === targetBranch) {
      setError('Choose two different branches.')
      return
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      setError('Quantity must be a whole number greater than zero.')
      return
    }
    const sourceStock = stockByMedicineAndBranch(medicine, sourceBranch)
    if (amount > sourceStock) {
      setError(`Only ${sourceStock} unexpired units are available at ${sourceBranch}.`)
      return
    }
    try {
      const fromBranch = branchDirectory.find((branch) => branch.name === sourceBranch)
      const toBranch = branchDirectory.find((branch) => branch.name === targetBranch)
      if (!fromBranch || !toBranch) {
        setError('The selected branch records could not be resolved.')
        return
      }
      await createStockTransfer({
        fromBranchId: fromBranch.id,
        toBranchId: toBranch.id,
        medicine,
        quantity: amount,
        notes: notes.trim(),
      })
      const [records, inventory] = await Promise.all([listStockTransfers(), getInventorySnapshot()])
      setBatches(inventory.batches)
      setTransfers(records.map((transfer: ApiStockTransfer): StockTransferRecord => ({
        id: Number(String(transfer.reference).split('-').at(-1)) || 0,
        reference: transfer.reference,
        medicine: transfer.medicine,
        from: transfer.from,
        to: transfer.to,
        quantity: transfer.quantity,
        date: transfer.date,
        status: transfer.status,
        notes: transfer.notes,
      })))
      setMessage('Stock transfer has been requested.')
      setQuery('')
      setStatusFilter('All statuses')
      setIsEditorOpen(false)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the stock transfer.')
    }
  }

  const updateStatus = async (transfer: StockTransferRecord, status: 'Approved' | 'Rejected' | 'Completed') => {
    try {
      await updateStockTransferStatus(transfer.reference, status)
      const [records, inventory] = await Promise.all([listStockTransfers(), getInventorySnapshot()])
      setBatches(inventory.batches)
      setTransfers(records.map((record: ApiStockTransfer): StockTransferRecord => ({
        id: Number(String(record.reference).split('-').at(-1)) || 0,
        reference: record.reference,
        medicine: record.medicine,
        from: record.from,
        to: record.to,
        quantity: record.quantity,
        date: record.date,
        status: record.status,
        notes: record.notes,
      })))
      setSelectedTransfer((current) => current?.reference === transfer.reference
        ? { ...transfer, status }
        : current)
      setMessage(`${transfer.reference} marked ${status.toLowerCase()}.`)
    } catch (statusError) {
      setMessage(statusError instanceof Error ? statusError.message : 'Could not update the transfer.')
    }
  }

  return (
    <section className="transfers-page" aria-labelledby="transfers-title">
      <div className="transfers-heading-row"><div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Stock Transfers</b></div><h1 id="transfers-title">Stock Transfers</h1><p>{canWorkAcrossBranches ? 'Review and coordinate stock movement across all pharmacy branches. Owners approve transfer requests.' : `Request incoming stock or prepare outgoing stock for ${assignedBranch?.name ?? 'your branch'}.`}</p></div><div className="transfers-heading-actions"><button className="transfers-stock-button" type="button" onClick={onNavigateHome}><Building2 size={14} /> Branch overview</button><button className="transfers-new-button" type="button" onClick={openNewTransfer}><Plus size={15} /> New transfer</button></div></div>

      {message && <div className="transfers-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="transfers-summary" aria-label="Transfer summary"><article><span className="transfer-summary-icon transfer-summary-icon--all"><ArrowRightLeft size={17} /></span><div><small>{isOwner ? 'Total transfers' : 'Branch transfers'}</small><strong>{visibleTransfers.length}</strong></div><span className="transfer-summary-note">{isOwner ? 'All branches' : assignedBranch?.name}</span></article><article><span className="transfer-summary-icon transfer-summary-icon--pending"><ClipboardList size={17} /></span><div><small>Pending requests</small><strong>{pendingCount}</strong></div><span className="transfer-summary-note">Needs approval</span></article><article><span className="transfer-summary-icon transfer-summary-icon--approved"><CircleCheck size={17} /></span><div><small>Approved</small><strong>{approvedCount}</strong></div><span className="transfer-summary-note">Ready to move</span></article></section>

      <section className="transfers-table-panel" aria-label="Transfer register"><div className="transfers-table-heading"><div><h2>Transfer register</h2><p>{filteredTransfers.length} of {visibleTransfers.length} transfers</p></div><div className="transfers-controls"><label className="transfers-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search transfers" aria-label="Search transfers" /></label><label className="transfers-filter"><SlidersHorizontal size={13} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by transfer status"><option>All statuses</option><option>Pending</option><option>Approved</option><option>Completed</option><option>Rejected</option></select><ChevronDown size={12} /></label></div></div>
        <div className="transfers-table-scroll"><table className="transfers-table"><thead><tr><th scope="col">Medicine</th><th scope="col">From branch</th><th scope="col">To branch</th><th scope="col">Quantity</th><th scope="col">Requested</th><th scope="col">Status</th><th scope="col" className="transfers-actions-heading">Actions</th></tr></thead><tbody>
          {filteredTransfers.map((transfer) => <tr key={transfer.id}><td><span className="transfer-medicine"><span><Package size={14} /></span><b>{transfer.medicine}</b><small>{transfer.reference}</small></span></td><td>{transfer.from}</td><td>{transfer.to}</td><td><b className="transfer-quantity">{transfer.quantity}</b> <small className="transfer-units">units</small></td><td>{formatDateOnly(transfer.date)}</td><td><span className={`transfer-status transfer-status--${transfer.status.toLowerCase()}`}><i />{transfer.status}</span></td><td><div className="transfer-row-actions"><button type="button" className="transfer-details-button" aria-label={`View ${transfer.reference} details`} onClick={() => setSelectedTransfer(transfer)}>Details</button>{isOwner && transfer.status === 'Pending' && <><button type="button" className="transfer-action-button transfer-action-button--approve" aria-label={`Approve ${transfer.reference}`} title="Approve transfer" onClick={() => updateStatus(transfer, 'Approved')}><Check size={13} /></button><button type="button" className="transfer-action-button transfer-action-button--reject" aria-label={`Reject ${transfer.reference}`} title="Reject transfer" onClick={() => updateStatus(transfer, 'Rejected')}><X size={13} /></button></>}{transfer.status === 'Approved' && <button type="button" className="transfer-action-button transfer-action-button--complete" aria-label={`Complete ${transfer.reference}`} title="Complete transfer" onClick={() => updateStatus(transfer, 'Completed')}><ArrowUpRight size={13} /></button>}</div></td></tr>)}
          {filteredTransfers.length === 0 && <tr><td className="transfers-empty" colSpan={7}>No transfers match your filters.</td></tr>}
        </tbody></table></div>
        <footer className="transfers-table-footer"><span>Showing <b>{filteredTransfers.length}</b> of <b>{visibleTransfers.length}</b> transfers</span><span>{completedCount} completed</span></footer>
      </section>

      <section className="branch-stock-panel" aria-label="Branch stock snapshot"><header><span><Package size={15} /></span><div><h2>Stock snapshot</h2><p>On-hand unexpired units by branch</p></div></header><div className="branch-stock-grid"><div className="branch-stock-medicine-label">Medicine</div>{visibleBranches.map((branch) => <div className="branch-stock-branch" key={branch}>{branch}</div>)}{catalogMedicines.map((item) => <div className="branch-stock-row" key={item}><b>{item}</b>{visibleBranches.map((branch) => <span key={branch}>{stockByMedicineAndBranch(item, branch)}</span>)}</div>)}</div></section>

      {isEditorOpen && createPortal(<div className="transfer-modal-backdrop" role="presentation"><section className="transfer-editor-modal" role="dialog" aria-modal="true" aria-labelledby="transfer-editor-title"><header><span className="transfer-editor-icon"><ArrowRightLeft size={18} /></span><div><h2 id="transfer-editor-title">New stock transfer</h2><p>Move or request stock across branches.</p></div><button type="button" className="transfer-modal-close" aria-label="Close dialog" onClick={() => setIsEditorOpen(false)}><X size={18} /></button></header>
        <form onSubmit={createTransfer}>{!canWorkAcrossBranches && <div className="transfer-direction-control" role="group" aria-label="Transfer direction"><button type="button" aria-pressed={transferDirection === 'Incoming'} className={transferDirection === 'Incoming' ? 'transfer-direction-button transfer-direction-button--active' : 'transfer-direction-button'} onClick={() => { setTransferDirection('Incoming'); setFrom(branches.find((name) => name !== assignedBranch?.name) ?? ''); setTo(assignedBranch?.name ?? '') }}>Request incoming</button><button type="button" aria-pressed={transferDirection === 'Outgoing'} className={transferDirection === 'Outgoing' ? 'transfer-direction-button transfer-direction-button--active' : 'transfer-direction-button'} onClick={() => { setTransferDirection('Outgoing'); setFrom(assignedBranch?.name ?? ''); setTo(branches.find((name) => name !== assignedBranch?.name) ?? '') }}>Prepare outgoing</button></div>}<div className="transfer-form-grid"><div><label htmlFor="transfer-from">From branch</label>{canWorkAcrossBranches ? <select id="transfer-from" value={from} onChange={(event) => { setFrom(event.target.value); if (to === event.target.value) setTo(branches.find((branch) => branch !== event.target.value) ?? '') }}>{branches.map((branch) => <option key={branch}>{branch}</option>)}</select> : transferDirection === 'Incoming' ? <select id="transfer-from" value={from} onChange={(event) => setFrom(event.target.value)}>{branches.filter((branch) => branch !== assignedBranch?.name).map((branch) => <option key={branch}>{branch}</option>)}</select> : <input id="transfer-from" value={assignedBranch?.name ?? ''} readOnly />}</div><div><label htmlFor="transfer-to">To branch</label>{canWorkAcrossBranches ? <select id="transfer-to" value={to} onChange={(event) => setTo(event.target.value)}>{branches.filter((branch) => branch !== from).map((branch) => <option key={branch}>{branch}</option>)}</select> : transferDirection === 'Incoming' ? <input id="transfer-to" value={assignedBranch?.name ?? ''} readOnly /> : <select id="transfer-to" value={to} onChange={(event) => setTo(event.target.value)}>{branches.filter((branch) => branch !== assignedBranch?.name).map((branch) => <option key={branch}>{branch}</option>)}</select>}</div></div><label htmlFor="transfer-medicine">Medicine</label><select id="transfer-medicine" value={medicine} onChange={(event) => setMedicine(event.target.value)}>{catalogMedicines.map((item) => <option key={item}>{item}</option>)}</select><div className="transfer-stock-hint"><Package size={13} />{stockByMedicineAndBranch(medicine, from)} unexpired units available at {from}</div><label htmlFor="transfer-quantity">Quantity to transfer</label><input type="number" min="1" max={Math.max(1, stockByMedicineAndBranch(medicine, from))} step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Enter units" /><label htmlFor="transfer-notes">Notes <small>Optional</small></label><textarea id="transfer-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Reason or handling notes..." />{error && <p className="transfer-form-error" role="alert">{error}</p>}<div className="transfer-modal-actions"><button type="button" className="transfer-cancel-button" onClick={() => setIsEditorOpen(false)}>Cancel</button><button type="submit" className="transfer-submit-button"><ArrowRightLeft size={14} /> Request transfer</button></div></form>
      </section></div>, document.body)}

      {selectedTransfer && <div className="transfer-modal-backdrop" role="presentation"><section className="transfer-detail-modal" role="dialog" aria-modal="true" aria-labelledby="transfer-detail-title"><header><span className="transfer-editor-icon"><Truck size={18} /></span><div><h2 id="transfer-detail-title">Transfer details</h2><p>{selectedTransfer.reference}</p></div><button type="button" className="transfer-modal-close" aria-label="Close details" onClick={() => setSelectedTransfer(null)}><X size={18} /></button></header><div className="transfer-route"><div><small>From</small><b>{selectedTransfer.from}</b></div><ArrowRightLeft size={17} /><div><small>To</small><b>{selectedTransfer.to}</b></div></div><dl><div><dt>Medicine</dt><dd>{selectedTransfer.medicine}</dd></div><div><dt>Quantity</dt><dd>{selectedTransfer.quantity} units</dd></div><div><dt>Requested</dt><dd>{formatDateOnly(selectedTransfer.date)}</dd></div><div><dt>Status</dt><dd><span className={`transfer-status transfer-status--${selectedTransfer.status.toLowerCase()}`}><i />{selectedTransfer.status}</span></dd></div></dl>{selectedTransfer.notes && <p className="transfer-detail-note"><b>Notes</b>{selectedTransfer.notes}</p>}<div className="transfer-modal-actions"><button type="button" className="transfer-cancel-button" onClick={() => setSelectedTransfer(null)}>Close</button>{isOwner && selectedTransfer.status === 'Pending' && <><button type="button" className="transfer-cancel-button" onClick={() => updateStatus(selectedTransfer, 'Rejected')}><X size={13} /> Reject</button><button type="button" className="transfer-submit-button" onClick={() => updateStatus(selectedTransfer, 'Approved')}><Check size={13} /> Approve</button></>}{selectedTransfer.status === 'Approved' && <button type="button" className="transfer-submit-button" onClick={() => updateStatus(selectedTransfer, 'Completed')}><ArrowDownToLine size={13} /> Complete transfer</button>}</div></section></div>}
    </section>
  )
}

export default StockTransfers
