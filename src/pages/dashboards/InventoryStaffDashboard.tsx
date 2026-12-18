import { useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowRight, ArrowRightLeft, Boxes, CalendarClock, CircleAlert, ClipboardList, Package, Pill, Truck } from 'lucide-react'
import type { CompanyBranch } from '../../storage/companyBranches.ts'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'
import type { CatalogMedicineRecord, PharmacyBatch, StockMovement, StockTransferRecord } from '../../storage/pharmacyInventory.ts'
import './InventoryStaffDashboard.css'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { calendarDaysBetween, dateKeyInTimeZone, formatDateOnly, formatTimestamp } from '../../utils/dateTime.ts'

interface InventoryStaffDashboardProps {
  branch: CompanyBranch | undefined
  branches: CompanyBranch[]
  batches: PharmacyBatch[]
  catalog: CatalogMedicineRecord[]
  purchases: PurchaseRecord[]
  movements: StockMovement[]
  transfers: StockTransferRecord[]
  onNavigate: (label: string) => void
}

function InventoryStaffDashboard({ branch, branches, batches, catalog, purchases, movements, transfers, onNavigate }: InventoryStaffDashboardProps) {
  const { timeZone } = useOrganizationTimezone()
  const [todayTimestamp] = useState(() => Date.now())
  const todayKey = dateKeyInTimeZone(todayTimestamp, timeZone)
  const isShared = !branch
  const branchId = branch?.id
  const branchName = branch?.name ?? 'All branches'
  const branchLabel = (id?: string) => branches.find((item) => item.id === (id ?? 'main'))?.name ?? 'Unknown branch'
  const visibleBranchIds = new Set(isShared ? branches.map((item) => item.id) : [branchId])
  const scopedBranches = isShared ? branches : branch ? [branch] : []
  const branchBatches = batches.filter((batch) => visibleBranchIds.has(batch.branchId))
  const branchMovements = movements.filter((movement) => visibleBranchIds.has(movement.branchId))
  const branchPurchases = purchases.filter((purchase) => visibleBranchIds.has(purchase.branchId ?? 'main'))
  const branchTransfers = isShared ? transfers : transfers.filter((transfer) => transfer.from === branchName || transfer.to === branchName)
  const validBatches = branchBatches.filter((batch) => batch.expiryDate >= todayKey)
  const totalStock = validBatches.reduce((sum, batch) => sum + batch.quantity, 0)
  const lowStock = scopedBranches.flatMap((scopeBranch) => {
    const medicineNames = new Set([
      ...catalog.map((medicine) => medicine.name),
      ...branchBatches.filter((batch) => batch.branchId === scopeBranch.id).map((batch) => batch.medicine),
    ])
    return [...medicineNames].map((name) => {
      const available = validBatches
        .filter((batch) => batch.branchId === scopeBranch.id && batch.medicine === name)
        .reduce((sum, batch) => sum + batch.quantity, 0)
      const reorderAt = catalog.find((medicine) => medicine.name === name)?.reorderAt ?? 0
      return { branchId: scopeBranch.id, branchName: scopeBranch.name, name, available, reorderAt }
    }).filter((item) => item.available <= item.reorderAt)
  }).sort((left, right) => left.available - right.available)
  const expiredBatches = branchBatches.filter((batch) => batch.quantity > 0 && batch.expiryDate < todayKey)
  const expiringBatches = branchBatches.filter((batch) => {
    if (batch.quantity <= 0 || batch.expiryDate < todayKey) return false
    const daysLeft = calendarDaysBetween(todayKey, batch.expiryDate)
    return daysLeft <= 90
  }).sort((left, right) => left.expiryDate.localeCompare(right.expiryDate))
  const featuredExpiryBatch = expiredBatches[0] ?? expiringBatches[0]
  const featuredBatchIsExpired = expiredBatches.length > 0
  const featuredBatchDaysLeft = featuredExpiryBatch && !featuredBatchIsExpired
    ? calendarDaysBetween(todayKey, featuredExpiryBatch.expiryDate)
    : undefined
  const pendingDeliveries = branchPurchases.filter((purchase) => purchase.status === 'Pending')
  const incomingTransfers = branchTransfers.filter((transfer) => (isShared || transfer.to === branchName) && ['Pending', 'Approved'].includes(transfer.status))
  const outgoingTransfers = branchTransfers.filter((transfer) => (isShared || transfer.from === branchName) && ['Pending', 'Approved'].includes(transfer.status))
  const recentMovements = useMemo(() => [...branchMovements]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 6), [branchMovements])
  const recentReceipts = useMemo(() => branchMovements
    .filter((movement) => movement.kind === 'Received')
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 5), [branchMovements])

  return (
    <section className="inventory-staff-dashboard" aria-labelledby="inventory-staff-title">
      <header className="inventory-staff-heading">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Inventory</b></div><p>INVENTORY WORKSPACE</p><h1 id="inventory-staff-title">{branchName}</h1><span>Inventory Staff · Stock, deliveries, and expiry tracking</span></div>
      </header>

      <aside className="inventory-staff-alert" aria-label="Expiry alerts">
        <span><CircleAlert size={16} /></span>
        <div>
          <b>{featuredExpiryBatch
            ? featuredBatchIsExpired
              ? `${featuredExpiryBatch.medicine} batch expired`
              : `${featuredExpiryBatch.medicine} expires in ${featuredBatchDaysLeft} ${featuredBatchDaysLeft === 1 ? 'day' : 'days'}`
            : 'No expired or near-expiry stock needs attention.'}</b>
          <p>{featuredExpiryBatch
            ? `${featuredExpiryBatch.branch} · Batch ${featuredExpiryBatch.batchNumber} · ${featuredExpiryBatch.quantity} units`
            : `${expiredBatches.length} expired · ${expiringBatches.length} expiring within 90 days`}</p>
        </div>
        <button type="button" onClick={() => onNavigate('Inventory')}>Review batches <ArrowRight size={13} /></button>
      </aside>

      <div className="inventory-staff-actions inventory-staff-dashboard-actions">
        <button type="button" onClick={() => onNavigate('Purchase Orders')}><ClipboardList size={14} /> Purchase orders</button>
        <button type="button" className="inventory-staff-primary" onClick={() => onNavigate('Stock Receiving')}><ArrowDownToLine size={14} /> Receive stock</button>
      </div>

      <section className="inventory-staff-stats" aria-label="Branch inventory summary">
        <article><span className="inventory-staff-icon inventory-staff-icon--blue"><Boxes size={18} /></span><small>Total stock units</small><strong>{totalStock.toLocaleString()}</strong><em>Unexpired stock</em></article>
        <article><span className="inventory-staff-icon inventory-staff-icon--amber"><CircleAlert size={18} /></span><small>Low-stock items</small><strong>{lowStock.length}</strong><em>At or below reorder level</em></article>
        <article><span className="inventory-staff-icon inventory-staff-icon--red"><Pill size={18} /></span><small>Expired batches</small><strong>{expiredBatches.length}</strong><em>With stock on hand</em></article>
        <article><span className="inventory-staff-icon inventory-staff-icon--violet"><CalendarClock size={18} /></span><small>Expiring soon</small><strong>{expiringBatches.length}</strong><em>Within 90 days</em></article>
        <article><span className="inventory-staff-icon inventory-staff-icon--mint"><Truck size={18} /></span><small>Pending deliveries</small><strong>{pendingDeliveries.length}</strong><em>Approved purchase orders</em></article>
      </section>

      <section className="inventory-staff-grid">
        <article className="inventory-staff-panel inventory-staff-low-stock">
          <header><div><h2>Low-stock medicine list</h2><p>{branchName} · Stock at or below reorder level</p></div><button type="button" onClick={() => onNavigate('Inventory')}>Inventory <ArrowRight size={13} /></button></header>
          {lowStock.length ? <div className="inventory-staff-list">{lowStock.slice(0, 6).map((item) => <div key={`${item.branchId}-${item.name}`}><span className="inventory-staff-row-icon"><Pill size={14} /></span><span className="inventory-staff-row-copy"><b>{item.name}</b><small>{item.branchName} · Reorder at {item.reorderAt} units</small></span><strong className={item.available === 0 ? 'inventory-staff-quantity--empty' : 'inventory-staff-quantity--low'}>{item.available}<small> units</small></strong></div>)}</div> : <p className="inventory-staff-empty-copy">No medicines are currently at or below their reorder levels.</p>}
        </article>

        <article className="inventory-staff-panel inventory-staff-expiry">
          <header><div><h2>Expiry alerts</h2><p>{expiredBatches.length} expired · {expiringBatches.length} expiring within 90 days</p></div><button type="button" onClick={() => onNavigate('Inventory')}>Review batches <ArrowRight size={13} /></button></header>
          {[...expiredBatches.map((batch) => ({ ...batch, expired: true })), ...expiringBatches.map((batch) => ({ ...batch, expired: false }))].slice(0, 6).length
            ? <div className="inventory-staff-list">{[...expiredBatches.map((batch) => ({ ...batch, expired: true })), ...expiringBatches.map((batch) => ({ ...batch, expired: false }))].slice(0, 6).map((batch) => <div key={batch.id}><span className={`inventory-staff-row-icon ${batch.expired ? 'inventory-staff-row-icon--red' : 'inventory-staff-row-icon--amber'}`}><CalendarClock size={14} /></span><span className="inventory-staff-row-copy"><b>{batch.medicine}</b><small>{isShared ? `${batch.branch} · ` : ''}Batch {batch.batchNumber} · Expires {formatDateOnly(batch.expiryDate)}</small></span><strong className={batch.expired ? 'inventory-staff-quantity--empty' : 'inventory-staff-quantity--low'}>{batch.expired ? 'Expired' : `${batch.quantity} units`}</strong></div>)}</div>
            : <p className="inventory-staff-empty-copy">No expired or near-expiry stock needs attention.</p>}
        </article>

        <article className="inventory-staff-panel inventory-staff-recent-activity">
          <header><div><h2>Recent stock activity</h2><p>Latest stock movements in {branchName}</p></div><button type="button" onClick={() => onNavigate('Reports')}>Stock report <ArrowRight size={13} /></button></header>
          {recentMovements.length ? <div className="inventory-staff-list">{recentMovements.map((movement) => <div key={movement.id}><span className={`inventory-staff-row-icon ${movement.direction === 'Incoming' ? 'inventory-staff-row-icon--green' : 'inventory-staff-row-icon--amber'}`}><Package size={14} /></span><span className="inventory-staff-row-copy"><b>{movement.kind}: {movement.medicine}</b><small>{isShared ? `${movement.branch} · ` : ''}{movement.batchNumber} · {movement.reference}</small></span><strong className={movement.direction === 'Incoming' ? 'inventory-staff-quantity--in' : 'inventory-staff-quantity--out'}>{movement.direction === 'Incoming' ? '+' : '-'}{movement.quantity}</strong></div>)}</div> : <p className="inventory-staff-empty-copy">Stock receipts, adjustments, sales, and transfers will appear here.</p>}
        </article>

        <article className="inventory-staff-panel inventory-staff-pending-deliveries">
          <header><div><h2>Pending deliveries</h2><p>Owner-approved purchase orders awaiting receipt</p></div><span className="inventory-staff-count">{pendingDeliveries.length}</span></header>
          {pendingDeliveries.length ? <div className="inventory-staff-list">{pendingDeliveries.slice(0, 5).map((purchase) => <div key={purchase.id}><span className="inventory-staff-row-icon"><Truck size={14} /></span><span className="inventory-staff-row-copy"><b>{purchase.reference} · {purchase.supplier}</b><small>{isShared ? `${branchLabel(purchase.branchId)} · ` : ''}Expected {formatDateOnly(purchase.expectedDate)} · {purchase.items.length} line items</small></span><button type="button" className="inventory-staff-inline-action" onClick={() => onNavigate('Purchase Orders')}>View</button></div>)}</div> : <p className="inventory-staff-empty-copy">No approved purchase orders are awaiting delivery.</p>}
        </article>

        <article className="inventory-staff-panel inventory-staff-transfer-requests">
          <header><div><h2>Stock transfer requests</h2><p>Incoming and outgoing requests for {branchName}</p></div><button type="button" onClick={() => onNavigate('Transfers')}>Manage <ArrowRight size={13} /></button></header>
          <div className="inventory-staff-transfer-summary"><span><ArrowDownToLine size={13} /> Incoming <b>{incomingTransfers.length}</b></span><span><ArrowRightLeft size={13} /> Outgoing <b>{outgoingTransfers.length}</b></span></div>
          {branchTransfers.filter((transfer) => ['Pending', 'Approved'].includes(transfer.status)).length
            ? <div className="inventory-staff-list">{branchTransfers.filter((transfer) => ['Pending', 'Approved'].includes(transfer.status)).slice(0, 5).map((transfer) => <div key={transfer.id}><span className="inventory-staff-row-icon"><ArrowRightLeft size={14} /></span><span className="inventory-staff-row-copy"><b>{transfer.reference} · {transfer.medicine}</b><small>{isShared ? `${transfer.from} → ${transfer.to}` : transfer.from === branchName ? `To ${transfer.to}` : `From ${transfer.from}`} · {transfer.quantity} units · {transfer.status}</small></span><button type="button" className="inventory-staff-inline-action" onClick={() => onNavigate('Transfers')}>Open</button></div>)}</div> : <p className="inventory-staff-empty-copy">No transfers need attention.</p>}
        </article>

        <article className="inventory-staff-panel inventory-staff-recent-receipts">
          <header><div><h2>Recently received</h2><p>Latest supplier stock receipts across {branchName.toLowerCase()}</p></div><button type="button" onClick={() => onNavigate('Stock Receiving')}>Receive <ArrowRight size={13} /></button></header>
          {recentReceipts.length ? <div className="inventory-staff-list">{recentReceipts.map((movement) => <div key={movement.id}><span className="inventory-staff-row-icon inventory-staff-row-icon--green"><Package size={14} /></span><span className="inventory-staff-row-copy"><b>{movement.medicine} · {movement.quantity} units</b><small>{isShared ? `${movement.branch} · ` : ''}Batch {movement.batchNumber} · {movement.reference}</small></span><time>{formatTimestamp(movement.createdAt, timeZone, { dateStyle: 'medium' })}</time></div>)}</div> : <p className="inventory-staff-empty-copy">No stock receipts have been recorded at this branch.</p>}
        </article>
      </section>
    </section>
  )
}

export default InventoryStaffDashboard
