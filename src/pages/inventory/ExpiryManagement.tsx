import { useEffect, useState } from 'react'
import { CalendarClock, CalendarDays, Check, ChevronDown, Clock3, Eye, Package, Search, SlidersHorizontal, TriangleAlert, X } from 'lucide-react'
import './ExpiryManagement.css'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import type { PharmacyBatch } from '../../storage/pharmacyInventory.ts'
import { getInventorySnapshot, markBatchExpiryReviewed } from '../../api/inventory.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatDateOnly } from '../../utils/dateTime.ts'

type ExpiryStatus = 'Expired' | 'Expiring soon' | 'Upcoming' | 'Good'

const horizonDays: Record<string, number> = { 'Next 3 months': 90, 'Next 6 months': 180, 'Next 12 months': 365 }

function daysUntilExpiry(expiryDate: string, todayKey: string) {
  const expiry = Date.parse(`${expiryDate}T00:00:00Z`)
  const today = Date.parse(`${todayKey}T00:00:00Z`)
  return Math.ceil((expiry - today) / 86400000)
}

function getExpiryStatus(expiryDate: string, todayKey: string): ExpiryStatus {
  const days = daysUntilExpiry(expiryDate, todayKey)
  if (days < 0) return 'Expired'
  if (days <= 30) return 'Expiring soon'
  if (days <= 90) return 'Upcoming'
  return 'Good'
}

function formatExpiryDate(expiryDate: string) {
  return formatDateOnly(expiryDate)
}

function ExpiryManagement({ onNavigateBack }: { onNavigateBack: () => void }) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const [todayTimestamp] = useState(() => Date.now())
  const todayKey = dateKeyInTimeZone(todayTimestamp, timeZone)
  const daysUntil = (expiryDate: string) => daysUntilExpiry(expiryDate, todayKey)
  const expiryStatus = (expiryDate: string) => getExpiryStatus(expiryDate, todayKey)
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canViewAllBranches = isOwner || isSharedInventoryStaff
  const branchDirectory = useCompanyBranches()
  const assignedBranch = branchDirectory.find((item) => item.id === user?.branchId)
  const branches = branchDirectory.map((item) => item.name)
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [query, setQuery] = useState('')
  const [branchFilter, setBranchFilter] = useState(canViewAllBranches ? 'All branches' : assignedBranch?.name ?? '')
  const [horizon, setHorizon] = useState('Next 12 months')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [selectedBatch, setSelectedBatch] = useState<PharmacyBatch | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getInventorySnapshot()
      .then((inventory) => {
        if (active) setBatches(inventory.batches)
      })
      .catch((loadError: unknown) => {
        console.error('Could not load expiry batches.', loadError)
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load inventory batches.')
      })
    return () => { active = false }
  }, [])

  const visibleBatches = canViewAllBranches ? batches : batches.filter((batch) => batch.branchId === user?.branchId)
  const expiredCount = visibleBatches.filter((batch) => batch.quantity > 0 && expiryStatus(batch.expiryDate) === 'Expired').length
  const urgentCount = visibleBatches.filter((batch) => batch.quantity > 0 && expiryStatus(batch.expiryDate) === 'Expiring soon').length
  const upcomingCount = visibleBatches.filter((batch) => batch.quantity > 0 && ['Expiring soon', 'Upcoming'].includes(expiryStatus(batch.expiryDate))).length
  const filteredBatches = visibleBatches.filter((batch) => {
    const matchesSearch = `${batch.medicine} ${batch.batchNumber} ${batch.branch}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesBranch = branchFilter === 'All branches' || batch.branch === branchFilter
    const matchesHorizon = daysUntil(batch.expiryDate) < 0 || daysUntil(batch.expiryDate) <= horizonDays[horizon]
    const matchesStatus = statusFilter === 'All statuses' || expiryStatus(batch.expiryDate) === statusFilter
    return matchesSearch && matchesBranch && matchesHorizon && matchesStatus
  }).sort((left, right) => daysUntil(left.expiryDate) - daysUntil(right.expiryDate))

  const toggleReviewed = async (batch: PharmacyBatch) => {
    const reviewed = !batch.reviewed
    try {
      await markBatchExpiryReviewed(batch.id, reviewed)
      setBatches((current) => current.map((item) => item.id === batch.id ? { ...item, reviewed } : item))
      setMessage(`${batch.medicine} (${batch.batchNumber}) marked ${reviewed ? 'as reviewed' : 'as not reviewed'}.`)
      setError('')
      setSelectedBatch(null)
    } catch (reviewError) {
      console.error('Could not update expiry review status.', reviewError)
      setError(reviewError instanceof Error ? reviewError.message : 'Could not update the expiry review status.')
    }
  }

  const activeAlertCount = expiredCount + urgentCount

  return (
    <section className="expiry-page" aria-labelledby="expiry-page-title">
      <div className="expiry-heading-row">
        <div>
          <div className="breadcrumbs"><span>Inventory</span><span>/</span><b>Expiry Management</b></div>
          <h1 id="expiry-page-title">Expiry Management</h1>
          <p>{canViewAllBranches ? 'Track batch expiry dates across all branches and prioritize stock before it expires.' : `Track batch expiry dates and prioritize stock before it expires at ${assignedBranch?.name ?? 'your branch'}.`}</p>
        </div>
        <button className="expiry-back-button" type="button" onClick={onNavigateBack}><CalendarDays size={14} /> Categories &amp; batches</button>
      </div>

      {message && <div className="expiry-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}
      {error && <div className="expiry-feedback" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X size={14} /></button></div>}

      {activeAlertCount > 0 && <div className="expiry-alert-banner"><span><TriangleAlert size={16} /></span><p><b>{activeAlertCount} {activeAlertCount === 1 ? 'batch needs' : 'batches need'} attention</b><small>{expiredCount} expired and {urgentCount} expiring within 30 days{canViewAllBranches ? ' across all branches.' : ` at ${assignedBranch?.name ?? 'your branch'}.`}</small></p><button type="button" onClick={() => { setStatusFilter('Expired'); setHorizon('Next 12 months') }}>Review expired</button></div>}

      <section className="expiry-summary" aria-label="Expiry summary">
        <article><span className="expiry-summary-icon expiry-summary-icon--expired"><TriangleAlert size={17} /></span><div><small>Expired</small><strong>{expiredCount}</strong></div><span className="expiry-summary-label">Requires removal</span></article>
        <article><span className="expiry-summary-icon expiry-summary-icon--urgent"><CalendarClock size={17} /></span><div><small>Expiring in 30 days</small><strong>{urgentCount}</strong></div><span className="expiry-summary-label">Urgent review</span></article>
        <article><span className="expiry-summary-icon expiry-summary-icon--upcoming"><Clock3 size={17} /></span><div><small>Due within 90 days</small><strong>{upcomingCount}</strong></div><span className="expiry-summary-label">Plan stock rotation</span></article>
      </section>

      <section className="expiry-table-panel" aria-label="Expiring medicine batches">
        <div className="expiry-table-heading"><div><h2>Batch expiry schedule</h2><p>{filteredBatches.length} {filteredBatches.length === 1 ? 'batch' : 'batches'} match your filters</p></div><div className="expiry-controls">
          <label className="expiry-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search medicine or batch" aria-label="Search expiry batches" /></label>
          {canViewAllBranches ? <label className="expiry-select"><Package size={14} /><select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} aria-label="Filter by branch"><option>All branches</option>{branches.map((branch) => <option key={branch}>{branch}</option>)}</select><ChevronDown size={13} /></label> : <span className="expiry-select"><Package size={14} />{assignedBranch?.name ?? 'Assigned branch'}</span>}
          <label className="expiry-select"><CalendarDays size={14} /><select value={horizon} onChange={(event) => setHorizon(event.target.value)} aria-label="Filter by expiry horizon"><option>Next 3 months</option><option>Next 6 months</option><option>Next 12 months</option></select><ChevronDown size={13} /></label>
          <label className="expiry-select expiry-status-select"><SlidersHorizontal size={14} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by expiry status"><option>All statuses</option><option>Expired</option><option>Expiring soon</option><option>Upcoming</option><option>Good</option></select><ChevronDown size={13} /></label>
        </div></div>

        <div className="expiry-table-scroll"><table className="expiry-table"><thead><tr><th scope="col">Medicine</th><th scope="col">Batch no.</th><th scope="col">Branch</th><th scope="col">Expiry date</th><th scope="col">Days left</th><th scope="col">Stock</th><th scope="col">Status</th><th scope="col" className="expiry-actions-heading">Actions</th></tr></thead><tbody>
          {filteredBatches.map((batch) => {
            const days = daysUntil(batch.expiryDate)
            const status = expiryStatus(batch.expiryDate)
            const statusClass = status === 'Expired' ? 'expired' : status === 'Expiring soon' ? 'urgent' : status === 'Upcoming' ? 'upcoming' : 'good'
            const isReviewed = batch.reviewed === true
            return <tr key={batch.id} className={statusClass === 'expired' ? 'expiry-row--expired' : ''}><td><span className="expiry-medicine-cell"><span className="expiry-row-icon"><Package size={14} /></span><span><b>{batch.medicine}</b>{isReviewed && <small className="expiry-reviewed-label"><Check size={10} /> Reviewed</small>}</span></span></td><td><code>{batch.batchNumber}</code></td><td>{batch.branch}</td><td><span className="expiry-date-cell"><CalendarDays size={13} />{formatExpiryDate(batch.expiryDate)}</span></td><td><span className={`expiry-days${days < 0 ? ' expiry-days--expired' : days <= 30 ? ' expiry-days--urgent' : ''}`}>{days < 0 ? `${Math.abs(days)} days ago` : days === 0 ? 'Today' : `${days} days`}</span></td><td>{batch.quantity} <small className="expiry-units">units</small></td><td><span className={`expiry-status expiry-status--${statusClass}`}><i />{status}</span></td><td><div className="expiry-row-actions"><button className="expiry-icon-button" type="button" aria-label={`View ${batch.batchNumber} details`} onClick={() => setSelectedBatch(batch)}><Eye size={14} /></button><button className={`expiry-review-button${isReviewed ? ' expiry-review-button--done' : ''}`} type="button" aria-label={isReviewed ? `Unreview ${batch.batchNumber}` : `Mark ${batch.batchNumber} reviewed`} onClick={() => toggleReviewed(batch)}><Check size={14} /></button></div></td></tr>
          })}
          {filteredBatches.length === 0 && <tr><td className="expiry-empty" colSpan={8}>No batches match these filters.</td></tr>}
        </tbody></table></div>
        <footer className="expiry-table-footer"><span>Showing <b>{filteredBatches.length}</b> of <b>{visibleBatches.length}</b> tracked batches</span><span>{canViewAllBranches ? 'Combined across all branches' : assignedBranch?.name}</span></footer>
      </section>

      {selectedBatch && <div className="expiry-modal-backdrop" role="presentation"><section className="expiry-detail-modal" role="dialog" aria-modal="true" aria-labelledby="expiry-detail-title"><header><span className="expiry-detail-icon"><Package size={18} /></span><div><h2 id="expiry-detail-title">Batch details</h2><p>{selectedBatch.batchNumber} · {selectedBatch.branch}</p></div><button type="button" className="expiry-modal-close" aria-label="Close details" onClick={() => setSelectedBatch(null)}><X size={18} /></button></header><h3>{selectedBatch.medicine}</h3><dl><div><dt>Expiry date</dt><dd>{formatExpiryDate(selectedBatch.expiryDate)}</dd></div><div><dt>Time remaining</dt><dd>{daysUntil(selectedBatch.expiryDate) < 0 ? `${Math.abs(daysUntil(selectedBatch.expiryDate))} days past expiry` : `${daysUntil(selectedBatch.expiryDate)} days`}</dd></div><div><dt>Branch stock</dt><dd>{selectedBatch.quantity} units</dd></div><div><dt>Status</dt><dd><span className={`expiry-status expiry-status--${expiryStatus(selectedBatch.expiryDate) === 'Expired' ? 'expired' : expiryStatus(selectedBatch.expiryDate) === 'Expiring soon' ? 'urgent' : expiryStatus(selectedBatch.expiryDate) === 'Upcoming' ? 'upcoming' : 'good'}`}><i />{expiryStatus(selectedBatch.expiryDate)}</span></dd></div></dl><div className="expiry-detail-actions"><button type="button" className="expiry-cancel-button" onClick={() => setSelectedBatch(null)}>Close</button><button type="button" className="expiry-mark-button" onClick={() => toggleReviewed(selectedBatch)}><Check size={14} />{selectedBatch.reviewed ? 'Mark unreviewed' : 'Mark reviewed'}</button></div></section></div>}
    </section>
  )
}

export default ExpiryManagement
