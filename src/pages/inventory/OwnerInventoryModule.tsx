import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowRightLeft,
  Boxes,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Download,
  Eye,
  History,
  Pill,
  Search,
  SlidersHorizontal,
  Tags,
  Truck,
  X,
} from 'lucide-react'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import { hasPermission } from '../../config/permissions.ts'
import {
  getInventorySnapshot,
  reviewInventoryAdjustment,
  reviewInventoryIssueReport,
  submitInventoryIssueReport,
  updateInventoryRestockRequest,
} from '../../api/inventory.ts'
import {
  type ApprovalRequest,
} from '../../storage/approvalRequests.ts'
import { createCatalogMedicine, getCatalogSnapshot } from '../../api/catalog.ts'
import { listStockTransfers, updateStockTransferStatus } from '../../api/transfers.ts'
import { listApprovals, resolveApproval } from '../../api/workflow.ts'
import {
  type CatalogMedicineRecord,
  type MedicineCategoryRecord,
  type PharmacyBatch,
  type PharmacyInventoryReport,
  type RestockRequest,
  type StockAdjustmentRequest,
  type StockMovement,
  type StockTransferRecord,
} from '../../storage/pharmacyInventory.ts'
import MedicineCategories from '../medicines/MedicineCategories.tsx'
import StockTransfers from '../transfers/StockTransfers.tsx'
import ExpiryManagement from './ExpiryManagement.tsx'
import StockReceiving from './StockReceiving.tsx'
import './OwnerInventoryModule.css'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatDateOnly, formatTimestamp } from '../../utils/dateTime.ts'

export type OwnerInventorySection =
  | 'Inventory Overview'
  | 'All Medicines'
  | 'Stock Details'
  | 'Medicine Categories & Batches'
  | 'Low Stock Alerts'
  | 'Expiry Management'
  | 'Stock Receiving'
  | 'Stock Adjustments'
  | 'Stock Transfers'
  | 'Stock Movement History'

interface MedicineRequestPayload {
  name: string
  category: string
}

interface CombinedMedicineRow {
  name: string
  category: string
  price: number
  reorderAt: number
  branchQuantities: Record<string, number>
  branchExpiredQuantities: Record<string, number>
  combinedStock: number
  expiredUnits: number
  batchCount: number
  status: 'In stock' | 'Low stock' | 'Out of stock'
}

interface BranchLowStockAlert {
  id: string
  branchId: string
  branch: string
  medicine: string
  available: number
  reorderAt: number
  status: 'Out of stock' | 'Low stock'
}

const sections: Array<{ id: OwnerInventorySection; label: string }> = [
  { id: 'Inventory Overview', label: 'Inventory Overview' },
  { id: 'All Medicines', label: 'All Medicines' },
  { id: 'Stock Details', label: 'Stock Details' },
  { id: 'Medicine Categories & Batches', label: 'Categories & Batches' },
  { id: 'Low Stock Alerts', label: 'Low Stock Alerts' },
  { id: 'Expiry Management', label: 'Expiry Management' },
  { id: 'Stock Receiving', label: 'Stock Receiving' },
  { id: 'Stock Adjustments', label: 'Stock Adjustments' },
  { id: 'Stock Transfers', label: 'Stock Transfers' },
  { id: 'Stock Movement History', label: 'Movement History' },
]

function daysUntil(expiryDate: string, todayKey: string) {
  const expiry = Date.parse(`${expiryDate}T00:00:00Z`)
  const today = Date.parse(`${todayKey}T00:00:00Z`)
  return Math.ceil((expiry - today) / 86400000)
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

interface OwnerInventoryModuleProps {
  onNavigateHome: () => void
  initialSection?: OwnerInventorySection
}

function OwnerInventoryModule({ onNavigateHome, initialSection = 'Inventory Overview' }: OwnerInventoryModuleProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canViewCrossBranchStock = user?.role === 'OWNER' || user?.role === 'INVENTORY_STAFF' || user?.role === 'PHARMACIST'
  const canManageStock = isOwner || (user !== null && hasPermission(user.role, 'inventory:manage'))
  const allBranches = useCompanyBranches()
  const branchDirectory = canViewCrossBranchStock ? allBranches : allBranches.filter((branch) => branch.id === user?.branchId)
  const visibleBranchIds = new Set(branchDirectory.map((branch) => branch.id))
  const visibleBranchNames = new Set(branchDirectory.map((branch) => branch.name))
  const [activeSection, setActiveSection] = useState<OwnerInventorySection>(() =>
    !canManageStock && ['Stock Receiving', 'Stock Adjustments'].includes(initialSection) ? 'Inventory Overview' : initialSection,
  )
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [catalog, setCatalog] = useState<CatalogMedicineRecord[]>([])
  const [categories, setCategories] = useState<MedicineCategoryRecord[]>([])
  const [adjustments, setAdjustments] = useState<StockAdjustmentRequest[]>([])
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([])
  const [restockRequests, setRestockRequests] = useState<RestockRequest[]>([])
  const [issueReports, setIssueReports] = useState<PharmacyInventoryReport[]>([])
  const [isIssueFormOpen, setIsIssueFormOpen] = useState(false)
  const [issueBranchId, setIssueBranchId] = useState('')
  const [issueKind, setIssueKind] = useState<'Damaged' | 'Expired'>('Damaged')
  const [issueBatchId, setIssueBatchId] = useState('')
  const [issueQuantity, setIssueQuantity] = useState('')
  const [issueNotes, setIssueNotes] = useState('')
  const [issueFormError, setIssueFormError] = useState('')
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [medicineRequests, setMedicineRequests] = useState<ApprovalRequest<MedicineRequestPayload>[]>([])
  const [message, setMessage] = useState('')
  const [inventoryError, setInventoryError] = useState('')
  const [todayTimestamp] = useState(() => Date.now())
  const todayIso = dateKeyInTimeZone(todayTimestamp, timeZone)
  const visibleBatches = batches.filter((batch) => visibleBranchIds.has(batch.branchId))

  // Filters across tabs
  const [medicineQuery, setMedicineQuery] = useState('')
  const [medicineCategoryFilter, setMedicineCategoryFilter] = useState('All categories')
  const [medicineStatusFilter, setMedicineStatusFilter] = useState('All statuses')
  const [selectedMedicineName, setSelectedMedicineName] = useState('')
  const [detailsBranchFilter, setDetailsBranchFilter] = useState('All branches')
  const [lowStockBranchFilter, setLowStockBranchFilter] = useState('All branches')
  const [adjustmentStatusFilter, setAdjustmentStatusFilter] = useState('Pending')
  const [movementBranchFilter, setMovementBranchFilter] = useState('All branches')
  const [movementDirectionFilter, setMovementDirectionFilter] = useState<'All' | 'Incoming' | 'Outgoing'>('All')
  const [movementTypeFilter, setMovementTypeFilter] = useState('All types')
  const [movementQuery, setMovementQuery] = useState('')

  useEffect(() => {
    let active = true
    getInventorySnapshot()
      .then((inventory) => {
        if (!active) return
        setBatches(inventory.batches)
        setAdjustments(inventory.adjustments)
        setRestockRequests(inventory.restockRequests)
        setIssueReports(inventory.reports)
        setMovements(inventory.movements)
        setInventoryError('')
      })
      .catch((error: unknown) => {
        console.error('Could not load inventory workspace data.', error)
        if (active) setInventoryError(error instanceof Error ? error.message : 'Could not load inventory data.')
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    let active = true
    Promise.all([getCatalogSnapshot(), listStockTransfers()])
      .then(([catalogSnapshot, transferRecords]) => {
        if (!active) return
        setCatalog(catalogSnapshot.medicines.map((medicine, index) => ({
          id: index + 1,
          name: medicine.name,
          category: medicine.category,
          price: medicine.price,
          stock: 0,
          reorderAt: medicine.reorderAt,
          dosageInstructions: medicine.dosageInstructions,
          usageInstructions: medicine.usageInstructions,
        })))
        setCategories(catalogSnapshot.categories.map((category, index) => ({
          id: index + 1,
          name: category.name,
          description: category.description,
        })))
        setTransfers(transferRecords.map((transfer, index) => ({
          id: index + 1,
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
      .catch((error) => setInventoryError(error instanceof Error ? error.message : 'Could not load catalog or transfers.'))
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listApprovals()
      .then((requests) => {
        if (!active) return
        setMedicineRequests(requests
          .filter((item) => item.type === 'medicine-create' && item.status === 'Pending')
          .map((item) => ({
            id: item.id,
            type: 'medicine-create',
            title: item.title,
            description: item.description,
            requester: item.requester,
            createdAt: item.createdAt,
            status: item.status,
            payload: item.payload as MedicineRequestPayload,
          })))
      })
      .catch((error) => setInventoryError(error instanceof Error ? error.message : 'Could not load medicine requests.'))
    return () => { active = false }
  }, [])

  // Build combined medicine rows across catalog + all branch batches
  const medicineLookup = new Map<string, CatalogMedicineRecord>(
    catalog.map((item) => [item.name, item]),
  )
  for (const batch of visibleBatches) {
    if (!medicineLookup.has(batch.medicine)) {
      medicineLookup.set(batch.medicine, {
        id: medicineLookup.size + 1,
        name: batch.medicine,
        category: 'General',
        price: 0,
        stock: 0,
        reorderAt: 0,
      })
    }
  }

  const combinedMedicines: CombinedMedicineRow[] = [...medicineLookup.values()].map((item) => {
    const itemBatches = visibleBatches.filter((batch) => batch.medicine === item.name)
    const branchQuantities: Record<string, number> = {}
    const branchExpiredQuantities: Record<string, number> = {}
    for (const branch of branchDirectory) {
      branchQuantities[branch.id] = itemBatches
        .filter((batch) => batch.branchId === branch.id && batch.expiryDate >= todayIso)
        .reduce((sum, batch) => sum + batch.quantity, 0)
      branchExpiredQuantities[branch.id] = itemBatches
        .filter((batch) => batch.branchId === branch.id && batch.expiryDate < todayIso)
        .reduce((sum, batch) => sum + batch.quantity, 0)
    }
    const combinedStock = Object.values(branchQuantities).reduce((sum, qty) => sum + qty, 0)
    const expiredUnits = Object.values(branchExpiredQuantities).reduce((sum, qty) => sum + qty, 0)
    const combinedReorder = item.reorderAt * branchDirectory.length
    const status: CombinedMedicineRow['status'] = combinedStock === 0
      ? 'Out of stock'
      : combinedStock <= combinedReorder
        ? 'Low stock'
        : 'In stock'

    return {
      name: item.name,
      category: item.category,
      price: item.price,
      reorderAt: combinedReorder,
      branchQuantities,
      branchExpiredQuantities,
      combinedStock,
      expiredUnits,
      batchCount: itemBatches.length,
      status,
    }
  })

  // Branch-level low stock alerts across all branches
  const lowStockAlerts: BranchLowStockAlert[] = branchDirectory.flatMap((branch) =>
    combinedMedicines.flatMap((med) => {
      const available = med.branchQuantities[branch.id] ?? 0
      const reorderAt = branchDirectory.length ? med.reorderAt / branchDirectory.length : 0
      if (available > reorderAt) return []
      return [{
        id: `${branch.id}-${med.name}`,
        branchId: branch.id,
        branch: branch.name,
        medicine: med.name,
        available,
        reorderAt,
        status: available === 0 ? 'Out of stock' : 'Low stock',
      }]
    }),
  )

  const totalStockUnits = visibleBatches
    .filter((batch) => batch.expiryDate >= todayIso)
    .reduce((sum, batch) => sum + batch.quantity, 0)

  const expiringBatches = visibleBatches.filter((batch) => {
    if (batch.quantity <= 0) return false
    const days = daysUntil(batch.expiryDate, todayIso)
    return days >= 0 && days <= 30
  })

  const expiredBatches = visibleBatches.filter((batch) => batch.quantity > 0 && batch.expiryDate < todayIso)

  const scopedAdjustments = adjustments.filter((item) => visibleBranchNames.has(item.branch))
  const scopedTransfers = isOwner
    ? transfers
    : transfers.filter((item) => visibleBranchNames.has(item.to))
  const scopedRestockRequests = restockRequests.filter((item) => visibleBranchNames.has(item.branch))
  const scopedIssueReports = issueReports.filter((item) => visibleBranchNames.has(item.branch))
  const issueReportBatches = visibleBatches.filter((batch) =>
    batch.branchId === issueBranchId &&
    batch.quantity > 0 &&
    (issueKind !== 'Expired' || batch.expiryDate < todayIso),
  )
  const scopedMovements = movements.filter((item) => visibleBranchIds.has(item.branchId))
  const pendingAdjustments = scopedAdjustments.filter((item) => item.status === 'Pending')
  const pendingTransfers = scopedTransfers.filter((item) => item.status === 'Pending')
  const pendingRestocks = scopedRestockRequests.filter((item) => item.status === 'Pending')
  const openIssues = scopedIssueReports.filter((item) => item.status === 'Reported')
  const totalPendingRequests = pendingAdjustments.length + pendingTransfers.length + pendingRestocks.length + openIssues.length + (isOwner ? medicineRequests.length : 0)

  const branchSummaries = branchDirectory.map((branch) => {
    const branchBatches = batches.filter((batch) => batch.branchId === branch.id)
    const unexpiredUnits = branchBatches
      .filter((batch) => batch.expiryDate >= todayIso)
      .reduce((sum, batch) => sum + batch.quantity, 0)
    const branchLow = lowStockAlerts.filter((alert) => alert.branchId === branch.id).length
    const branchExpiring = branchBatches.filter((batch) => {
      if (batch.quantity <= 0) return false
      const days = daysUntil(batch.expiryDate, todayIso)
      return days >= 0 && days <= 30
    }).length
    const branchExpired = branchBatches.filter((batch) => batch.quantity > 0 && batch.expiryDate < todayIso).length
    return {
      ...branch,
      unexpiredUnits,
      batchCount: branchBatches.length,
      branchLow,
      branchExpiring,
      branchExpired,
    }
  })

  // Handlers for Owner approvals
  const handleAdjustmentReview = async (request: StockAdjustmentRequest, status: 'Approved' | 'Rejected') => {
    try {
      await reviewInventoryAdjustment(request.id, status)
      const inventory = await getInventorySnapshot()
      setBatches(inventory.batches)
      setAdjustments(inventory.adjustments)
      setMovements(inventory.movements)
      setInventoryError('')
      setMessage(
        status === 'Approved'
          ? `Approved adjustment for ${request.medicine} (${request.batchNumber}) at ${request.branch}: ${request.currentQuantity} → ${request.proposedQuantity} units.`
          : `Rejected stock adjustment request for ${request.medicine} (${request.batchNumber}).`,
      )
    } catch (error) {
      console.error('Could not process stock adjustment request.', error)
      setInventoryError(error instanceof Error ? error.message : 'Could not process adjustment request.')
    }
  }

  const handleTransferReview = async (transfer: StockTransferRecord, status: 'Approved' | 'Rejected') => {
    try {
      await updateStockTransferStatus(transfer.reference, status)
      const records = await listStockTransfers()
      setTransfers(records.map((item, index) => ({
        id: index + 1,
        reference: item.reference,
        medicine: item.medicine,
        from: item.from,
        to: item.to,
        quantity: item.quantity,
        date: item.date,
        status: item.status,
        notes: item.notes,
      })))
      setMessage(`${transfer.reference} (${transfer.from} → ${transfer.to}) marked ${status.toLowerCase()}.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update this transfer.')
    }
  }

  const handleMedicineRequest = async (request: ApprovalRequest<MedicineRequestPayload>, approved: boolean) => {
    if (approved) {
      const snapshot = await getCatalogSnapshot()
      const current = snapshot.medicines.map((medicine, index) => ({
        id: index + 1,
        name: medicine.name,
        category: medicine.category,
        price: medicine.price,
        stock: 0,
        reorderAt: medicine.reorderAt,
      }))
      if (current.some((item) => item.name.toLowerCase() === request.payload.name.toLowerCase())) {
        await resolveApproval(request.id, 'Rejected')
        setMessage(`${request.payload.name} already exists in the catalog; request rejected.`)
        return
      }
      await createCatalogMedicine({
        name: request.payload.name,
        category: request.payload.category,
        price: 0,
        reorderAt: 50,
      })
      await resolveApproval(request.id, 'Approved')
      setMedicineRequests((current) => current.filter((item) => item.id !== request.id))
      setMessage(`${request.payload.name} approved and added to the central catalog.`)
    } else {
      await resolveApproval(request.id, 'Rejected')
      setMedicineRequests((current) => current.filter((item) => item.id !== request.id))
      setMessage(`Medicine request for ${request.payload.name} was rejected.`)
    }
  }

  const handleRestockStatus = async (request: RestockRequest, status: RestockRequest['status']) => {
    if (status === 'Pending') return
    try {
      await updateInventoryRestockRequest(request.id, status)
      const inventory = await getInventorySnapshot()
      setRestockRequests(inventory.restockRequests)
      setInventoryError('')
      setMessage(`Restock request ${request.id} for ${request.medicine} marked ${status.toLowerCase()}.`)
    } catch (error) {
      console.error('Could not update restock request.', error)
      setInventoryError(error instanceof Error ? error.message : 'Could not update the restock request.')
    }
  }

  const handleIssueReviewed = async (report: PharmacyInventoryReport) => {
    try {
      await reviewInventoryIssueReport(report.id)
      const inventory = await getInventorySnapshot()
      setIssueReports(inventory.reports)
      setInventoryError('')
      setMessage(`${report.kind} report for ${report.medicine} (${report.batchNumber}) marked reviewed.`)
    } catch (error) {
      console.error('Could not review inventory issue report.', error)
      setInventoryError(error instanceof Error ? error.message : 'Could not review the inventory issue report.')
    }
  }

  const handleIssueReportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const batch = issueReportBatches.find((item) => item.id === issueBatchId)
    const quantity = Number(issueQuantity)
    if (!batch || !Number.isSafeInteger(quantity) || quantity <= 0 || quantity > batch.quantity || !issueNotes.trim()) {
      setIssueFormError('Choose an eligible batch, enter a valid quantity and provide notes.')
      return
    }
    try {
      await submitInventoryIssueReport({
        branchId: issueBranchId,
        batchId: batch.id,
        kind: issueKind,
        quantity,
        notes: issueNotes.trim(),
      })
      setIssueFormError('')
      setIssueQuantity('')
      setIssueNotes('')
      setIssueBatchId('')
      setIsIssueFormOpen(false)
      setMessage(`${issueKind} stock report submitted for Owner review.`)
      try {
        const inventory = await getInventorySnapshot()
        setIssueReports(inventory.reports)
        setBatches(inventory.batches)
        setInventoryError('')
      } catch (error) {
        console.error('Issue report was submitted, but inventory refresh failed.', error)
        setInventoryError(error instanceof Error
          ? `Issue report was submitted, but inventory could not refresh: ${error.message}`
          : 'Issue report was submitted, but inventory could not refresh.')
      }
    } catch (error) {
      console.error('Could not submit an inventory issue report.', error)
      setIssueFormError(error instanceof Error ? error.message : 'Could not submit this inventory issue report.')
    }
  }

  const openMedicineStockDetails = (medicineName: string) => {
    setSelectedMedicineName(medicineName)
    setActiveSection('Stock Details')
  }

  // Filtered lists
  const allCategoryNames = [...new Set(combinedMedicines.map((item) => item.category))]
  const filteredMedicines = combinedMedicines.filter((item) => {
    const matchesQuery = `${item.name} ${item.category}`.toLowerCase().includes(medicineQuery.trim().toLowerCase())
    const matchesCategory = medicineCategoryFilter === 'All categories' || item.category === medicineCategoryFilter
    const matchesStatus = medicineStatusFilter === 'All statuses' || item.status === medicineStatusFilter
    return matchesQuery && matchesCategory && matchesStatus
  })

  const effectiveSelectedMedicine = selectedMedicineName || combinedMedicines[0]?.name || ''
  const selectedMedicineRow = combinedMedicines.find((item) => item.name === effectiveSelectedMedicine)
  const selectedMedicineBatches = batches.filter((batch) =>
    batch.medicine === effectiveSelectedMedicine &&
    visibleBranchIds.has(batch.branchId) &&
    (detailsBranchFilter === 'All branches' || batch.branch === detailsBranchFilter),
  )

  const filteredLowAlerts = lowStockAlerts.filter((alert) =>
    lowStockBranchFilter === 'All branches' || alert.branch === lowStockBranchFilter,
  )

  const filteredAdjustments = scopedAdjustments.filter((request) =>
    adjustmentStatusFilter === 'All' || request.status === adjustmentStatusFilter,
  )

  const filteredMovements = scopedMovements.filter((movement) => {
    const matchesBranch = movementBranchFilter === 'All branches' || movement.branch === movementBranchFilter
    const matchesDirection = movementDirectionFilter === 'All' || movement.direction === movementDirectionFilter
    const matchesType = movementTypeFilter === 'All types' || movement.kind === movementTypeFilter
    const matchesQuery = `${movement.medicine} ${movement.batchNumber} ${movement.reference} ${movement.recordedBy} ${movement.notes}`
      .toLowerCase()
      .includes(movementQuery.trim().toLowerCase())
    return matchesBranch && matchesDirection && matchesType && matchesQuery
  })

  const exportMovementsCsv = () => {
    downloadCsv('owner-stock-movement-history.csv', [
      ['Date', 'Branch', 'Direction', 'Type', 'Medicine', 'Batch', 'Quantity', 'Reference', 'Recorded By', 'Notes'],
      ...filteredMovements.map((item) => [
        formatTimestamp(item.createdAt, timeZone),
        item.branch,
        item.direction,
        item.kind,
        item.medicine,
        item.batchNumber,
        item.quantity,
        item.reference,
        item.recordedBy,
        item.notes,
      ]),
    ])
    setMessage('Stock movement history exported as CSV.')
  }

  return (
    <section className="owner-inv-module" aria-labelledby="owner-inv-title">
      <div className="owner-inv-topbar">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><span>Inventory</span><span>/</span><b>{activeSection}</b></div>
          <h1 id="owner-inv-title">{isOwner ? 'Owner Inventory Control' : 'Branch Inventory'}</h1>
          <p>{canViewCrossBranchStock ? 'Combined stock, batches, expiry alerts, operations, and approvals across all pharmacy branches.' : `Monitor stock, batches, and expiry alerts for ${branchDirectory[0]?.name ?? 'your branch'}.`}</p>
        </div>
        <div className="owner-inv-top-actions">
          {canManageStock && <button type="button" className="owner-inv-secondary-btn" onClick={() => setActiveSection('Stock Receiving')}>
            <ArrowDownToLine size={14} /> Receive stock
          </button>}
          <button type="button" className="owner-inv-primary-btn" onClick={onNavigateHome}>
            Back to dashboard
          </button>
        </div>
      </div>

      <nav className="owner-inv-subnav" aria-label="Inventory sections">
        {sections.filter(({ id }) =>
          (canManageStock || id !== 'Stock Adjustments') &&
          (canManageStock || id !== 'Stock Receiving') &&
          (id !== 'Stock Transfers' || hasPermission(user?.role ?? 'OWNER', 'transfers:view')),
        ).map(({ id, label }) => {
          const badge = id === 'Low Stock Alerts'
            ? lowStockAlerts.length
            : id === 'Expiry Management'
              ? expiringBatches.length + expiredBatches.length
              : id === 'Stock Adjustments'
                ? pendingAdjustments.length
                : id === 'Stock Transfers'
                  ? pendingTransfers.length
                  : 0
          return (
            <button
              key={id}
              type="button"
              className={`owner-inv-tab${activeSection === id ? ' owner-inv-tab--active' : ''}`}
              aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => setActiveSection(id)}
            >
              <span>{label}</span>
              {badge > 0 && <b className="owner-inv-tab-badge">{badge}</b>}
            </button>
          )
        })}
      </nav>

      {message && (
        <div className="owner-inv-feedback" role="status">
          <span>{message}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button>
        </div>
      )}
      {inventoryError && (
        <div className="owner-inv-feedback" role="alert">
          <span>{inventoryError}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setInventoryError('')}><X size={14} /></button>
        </div>
      )}

      {activeSection === 'Inventory Overview' && (
        <div className="owner-inv-overview">
          <section className="owner-inv-kpis" aria-label="Combined inventory summary">
            <article className="owner-inv-kpi-card" onClick={() => setActiveSection('All Medicines')}>
              <span className="owner-inv-kpi-icon owner-inv-kpi-icon--mint"><Pill size={18} /></span>
              <div><small>Total medicines</small><strong>{combinedMedicines.length}</strong><span>{categories.length} categories</span></div>
            </article>
            <article className="owner-inv-kpi-card" onClick={() => setActiveSection('Stock Details')}>
              <span className="owner-inv-kpi-icon owner-inv-kpi-icon--blue"><Boxes size={18} /></span>
              <div><small>Stock units</small><strong>{totalStockUnits.toLocaleString()}</strong><span>{isOwner || isSharedInventoryStaff ? 'Unexpired across all branches' : `Unexpired at ${branchDirectory[0]?.name ?? 'your branch'}`}</span></div>
            </article>
            <article className="owner-inv-kpi-card" onClick={() => setActiveSection('Low Stock Alerts')}>
              <span className="owner-inv-kpi-icon owner-inv-kpi-icon--amber"><AlertTriangle size={18} /></span>
              <div><small>Low-stock alerts</small><strong>{lowStockAlerts.length}</strong><span>Branch items need restock</span></div>
            </article>
            <article className="owner-inv-kpi-card" onClick={() => setActiveSection('Expiry Management')}>
              <span className="owner-inv-kpi-icon owner-inv-kpi-icon--amber"><CalendarClock size={18} /></span>
              <div><small>Expiring batches</small><strong>{expiringBatches.length}</strong><span>Within 30 days</span></div>
            </article>
            <article className="owner-inv-kpi-card" onClick={() => setActiveSection('Expiry Management')}>
              <span className="owner-inv-kpi-icon owner-inv-kpi-icon--danger"><CircleAlert size={18} /></span>
              <div><small>Expired batches</small><strong>{expiredBatches.length}</strong><span>With remaining stock</span></div>
            </article>
          </section>

          <div className="owner-inv-overview-grid">
            <section className="owner-inv-panel" aria-label="Branch inventory breakdown">
              <header className="owner-inv-panel-header">
                <div>
                  <h2>{isOwner || isSharedInventoryStaff ? 'Combined branch stock overview' : `${branchDirectory[0]?.name ?? 'Branch'} stock overview`}</h2>
                  <p>{isOwner ? 'Live stock distribution, low-stock counts, and batch expiry health per location' : 'Live stock levels, low-stock counts, and batch expiry health for your assigned branch'}</p>
                </div>
                <button type="button" className="owner-inv-link-btn" onClick={() => setActiveSection('Stock Details')}>
                  Stock details <ArrowRight size={13} />
                </button>
              </header>
              <div className="owner-inv-table-scroll">
                <table className="owner-inv-table">
                  <thead>
                    <tr>
                      <th>Branch</th>
                      <th>Unexpired units</th>
                      <th>Batches</th>
                      <th>Low stock</th>
                      <th>Expiring (30d)</th>
                      <th>Expired</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchSummaries.map((item) => (
                      <tr key={item.id}>
                        <td><span className="owner-inv-cell-main"><Building2 size={14} /><b>{item.name}</b></span></td>
                        <td><strong>{item.unexpiredUnits.toLocaleString()}</strong> units</td>
                        <td>{item.batchCount}</td>
                        <td><span className={`owner-inv-pill ${item.branchLow > 0 ? 'owner-inv-pill--amber' : 'owner-inv-pill--green'}`}>{item.branchLow} alerts</span></td>
                        <td><span className={`owner-inv-pill ${item.branchExpiring > 0 ? 'owner-inv-pill--amber' : 'owner-inv-pill--neutral'}`}>{item.branchExpiring} batches</span></td>
                        <td><span className={`owner-inv-pill ${item.branchExpired > 0 ? 'owner-inv-pill--danger' : 'owner-inv-pill--green'}`}>{item.branchExpired} expired</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {isOwner && <section className="owner-inv-panel" aria-label="Pending owner inventory approvals">
              <header className="owner-inv-panel-header">
                <div>
                  <h2>Pending requests &amp; approvals</h2>
                  <p>{totalPendingRequests} item{totalPendingRequests === 1 ? '' : 's'} awaiting Owner action</p>
                </div>
                <span className="owner-inv-badge-count">{totalPendingRequests}</span>
              </header>
              <div className="owner-inv-approval-list">
                {pendingAdjustments.map((request) => (
                  <article key={request.id} className="owner-inv-approval-item">
                    <div>
                      <span className="owner-inv-tag owner-inv-tag--amber">Adjustment</span>
                      <b>{request.medicine} · Batch {request.batchNumber}</b>
                      <small>{request.branch} · System {request.currentQuantity} → Counted {request.proposedQuantity} · {request.requestedBy}</small>
                    </div>
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleAdjustmentReview(request, 'Approved')}><Check size={13} /> Approve</button>
                      <button type="button" className="owner-inv-reject-btn" onClick={() => handleAdjustmentReview(request, 'Rejected')}><X size={13} /> Reject</button>
                    </div>
                  </article>
                ))}
                {pendingTransfers.map((transfer) => (
                  <article key={transfer.id} className="owner-inv-approval-item">
                    <div>
                      <span className="owner-inv-tag owner-inv-tag--blue">Transfer</span>
                      <b>{transfer.medicine} · {transfer.quantity} units</b>
                      <small>{transfer.reference} · {transfer.from} → {transfer.to}</small>
                    </div>
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleTransferReview(transfer, 'Approved')}><Check size={13} /> Approve</button>
                      <button type="button" className="owner-inv-reject-btn" onClick={() => handleTransferReview(transfer, 'Rejected')}><X size={13} /> Reject</button>
                    </div>
                  </article>
                ))}
                {medicineRequests.map((request) => (
                  <article key={request.id} className="owner-inv-approval-item">
                    <div>
                      <span className="owner-inv-tag owner-inv-tag--green">New medicine</span>
                      <b>{request.payload.name}</b>
                      <small>{request.payload.category} · Requested by {request.requester}</small>
                    </div>
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleMedicineRequest(request, true)}><Check size={13} /> Approve</button>
                      <button type="button" className="owner-inv-reject-btn" onClick={() => handleMedicineRequest(request, false)}><X size={13} /> Reject</button>
                    </div>
                  </article>
                ))}
                {pendingRestocks.map((request) => (
                  <article key={request.id} className="owner-inv-approval-item">
                    <div>
                      <span className="owner-inv-tag owner-inv-tag--amber">Restock</span>
                      <b>{request.medicine} · {request.quantity} units</b>
                      <small>{request.branch} · {request.requestedBy}</small>
                    </div>
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleRestockStatus(request, 'Purchase submitted')}><Check size={13} /> Approve restock</button>
                    </div>
                  </article>
                ))}
                {openIssues.map((report) => (
                  <article key={report.id} className="owner-inv-approval-item">
                    <div>
                      <span className="owner-inv-tag owner-inv-tag--danger">{report.kind}</span>
                      <b>{report.medicine} · Batch {report.batchNumber} ({report.quantity} units)</b>
                      <small>{report.branch} · {report.notes}</small>
                    </div>
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleIssueReviewed(report)}><Check size={13} /> Mark reviewed</button>
                    </div>
                  </article>
                ))}
                {totalPendingRequests === 0 && (
                  <p className="owner-inv-empty-state">All branch stock adjustments, transfers, restock requests, and issue reports are up to date.</p>
                )}
              </div>
            </section>}
          </div>

          <section className="owner-inv-quick-grid" aria-label="Inventory operations shortcuts">
            <button type="button" onClick={() => setActiveSection('Medicine Categories & Batches')}><span><Tags size={16} /></span><div><b>Manage categories &amp; batches</b><small>{categories.length} categories · {visibleBatches.length} batches</small></div><ArrowRight size={14} /></button>
            {canManageStock && <button type="button" onClick={() => setActiveSection('Stock Receiving')}><span><ArrowDownToLine size={16} /></span><div><b>Stock receiving</b><small>Record supplier deliveries &amp; batch expiry</small></div><ArrowRight size={14} /></button>}
            {hasPermission(user?.role ?? 'OWNER', 'transfers:view') && <button type="button" onClick={() => setActiveSection('Stock Transfers')}><span><Truck size={16} /></span><div><b>Stock transfers</b><small>{scopedTransfers.length} tracked branch transfers</small></div><ArrowRight size={14} /></button>}
            <button type="button" onClick={() => setActiveSection('Stock Movement History')}><span><History size={16} /></span><div><b>Stock movement history</b><small>{scopedMovements.length} logged incoming &amp; outgoing events</small></div><ArrowRight size={14} /></button>
          </section>
        </div>
      )}

      {activeSection === 'All Medicines' && (
        <section className="owner-inv-panel" aria-label="All medicines across all branches">
          <header className="owner-inv-panel-header owner-inv-panel-header--wrap">
            <div>
              <h2>All Medicines (Combined Branch Stock)</h2>
              <p>{filteredMedicines.length} of {combinedMedicines.length} medicines shown across all branches</p>
            </div>
            <div className="owner-inv-controls">
              <label className="owner-inv-search"><Search size={14} /><input value={medicineQuery} onChange={(event) => setMedicineQuery(event.target.value)} placeholder="Search medicine or category..." aria-label="Search all medicines" /></label>
              <label className="owner-inv-select"><SlidersHorizontal size={13} /><select value={medicineCategoryFilter} onChange={(event) => setMedicineCategoryFilter(event.target.value)} aria-label="Filter by category"><option>All categories</option>{allCategoryNames.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={13} /></label>
              <label className="owner-inv-select"><select value={medicineStatusFilter} onChange={(event) => setMedicineStatusFilter(event.target.value)} aria-label="Filter by stock status"><option>All statuses</option><option>In stock</option><option>Low stock</option><option>Out of stock</option></select><ChevronDown size={13} /></label>
            </div>
          </header>
          <div className="owner-inv-table-scroll">
            <table className="owner-inv-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Category</th>
                  {branchDirectory.map((branch) => <th key={branch.id}>{branch.name}</th>)}
                  <th>Combined stock</th>
                  <th>Status</th>
                  <th className="owner-inv-actions-col">Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredMedicines.map((med) => (
                  <tr key={med.name}>
                    <td><span className="owner-inv-cell-main"><Pill size={14} /><b>{med.name}</b></span></td>
                    <td><span className="owner-inv-cat-chip">{med.category}</span></td>
                    {branchDirectory.map((branch) => <td key={branch.id}>{med.branchQuantities[branch.id] ?? 0}</td>)}
                    <td><strong>{med.combinedStock}</strong> <small>units</small></td>
                    <td>
                      <span className={`owner-inv-pill ${med.status === 'In stock' ? 'owner-inv-pill--green' : med.status === 'Low stock' ? 'owner-inv-pill--amber' : 'owner-inv-pill--danger'}`}>
                        {med.status}
                      </span>
                    </td>
                    <td className="owner-inv-actions-col">
                      <button type="button" className="owner-inv-detail-btn" onClick={() => openMedicineStockDetails(med.name)}>
                        <Eye size={13} /> Stock details
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredMedicines.length === 0 && (
                  <tr><td colSpan={branchDirectory.length + 5} className="owner-inv-empty-cell">No medicines match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeSection === 'Stock Details' && (
        <div className="owner-inv-details-stack">
          <section className="owner-inv-panel" aria-label="Stock details selector">
            <header className="owner-inv-panel-header owner-inv-panel-header--wrap">
              <div>
                <h2>Stock Details by Medicine &amp; Branch</h2>
                <p>Inspect branch quantities, batch numbers, expiry dates, and expired stock</p>
              </div>
              <div className="owner-inv-controls">
                <label className="owner-inv-select">
                  <Pill size={13} />
                  <select value={effectiveSelectedMedicine} onChange={(event) => setSelectedMedicineName(event.target.value)} aria-label="Select medicine for stock details">
                    {combinedMedicines.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                  </select>
                  <ChevronDown size={13} />
                </label>
                <label className="owner-inv-select">
                  <Building2 size={13} />
                  <select value={detailsBranchFilter} onChange={(event) => setDetailsBranchFilter(event.target.value)} aria-label="Filter stock details by branch">
                    <option>All branches</option>
                    {branchDirectory.map((branch) => <option key={branch.id}>{branch.name}</option>)}
                  </select>
                  <ChevronDown size={13} />
                </label>
              </div>
            </header>

            {selectedMedicineRow && (
              <div className="owner-inv-branch-cards">
                {branchDirectory.map((branch) => {
                  const qty = selectedMedicineRow.branchQuantities[branch.id] ?? 0
                  const expiredQty = selectedMedicineRow.branchExpiredQuantities[branch.id] ?? 0
                  const reorderAt = catalog.find((item) => item.name === selectedMedicineRow.name)?.reorderAt ?? 0
                  const branchBatchesCount = batches.filter((b) => b.branchId === branch.id && b.medicine === selectedMedicineRow.name).length
                  return (
                    <article key={branch.id} className="owner-inv-branch-card">
                      <header><b>{branch.name}</b><span>{branchBatchesCount} batches</span></header>
                      <strong>{qty} <small>unexpired units</small></strong>
                      <p>Reorder level: {reorderAt} · Expired: {expiredQty} units</p>
                    </article>
                  )
                })}
                <article className="owner-inv-branch-card owner-inv-branch-card--total">
                  <header><b>Combined Total</b><span>{selectedMedicineRow.batchCount} batches</span></header>
                  <strong>{selectedMedicineRow.combinedStock} <small>unexpired units</small></strong>
                  <p>Category: {selectedMedicineRow.category} · Expired: {selectedMedicineRow.expiredUnits} units</p>
                </article>
              </div>
            )}

            <div className="owner-inv-table-scroll">
              <table className="owner-inv-table">
                <thead>
                  <tr>
                    <th>Batch no.</th>
                    <th>Branch</th>
                    <th>Expiry date</th>
                    <th>Days remaining</th>
                    <th>Quantity</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedMedicineBatches.map((batch) => {
                    const days = daysUntil(batch.expiryDate, todayIso)
                    const statusLabel = days < 0 ? 'Expired' : days <= 30 ? 'Expiring soon' : 'Good'
                    return (
                      <tr key={batch.id}>
                        <td><code>{batch.batchNumber}</code></td>
                        <td>{batch.branch}</td>
                        <td>{formatDateOnly(batch.expiryDate)}</td>
                        <td>{days < 0 ? `${Math.abs(days)} days ago` : `${days} days`}</td>
                        <td><strong>{batch.quantity}</strong> units</td>
                        <td><span className={`owner-inv-pill ${statusLabel === 'Good' ? 'owner-inv-pill--green' : statusLabel === 'Expiring soon' ? 'owner-inv-pill--amber' : 'owner-inv-pill--danger'}`}>{statusLabel}</span></td>
                      </tr>
                    )
                  })}
                  {selectedMedicineBatches.length === 0 && (
                    <tr><td colSpan={6} className="owner-inv-empty-cell">No batches recorded for this selection.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeSection === 'Medicine Categories & Batches' && (
        <MedicineCategories
          onNavigateHome={() => setActiveSection('Inventory Overview')}
          onNavigateReceiving={() => setActiveSection('Stock Receiving')}
          onNavigateExpiry={() => setActiveSection('Expiry Management')}
        />
      )}

      {activeSection === 'Low Stock Alerts' && (
        <div className="owner-inv-details-stack">
          <section className="owner-inv-panel" aria-label="Low stock alerts across branches">
            <header className="owner-inv-panel-header owner-inv-panel-header--wrap">
              <div>
                <h2>Low Stock Alerts Across All Branches</h2>
                <p>{filteredLowAlerts.length} item{filteredLowAlerts.length === 1 ? '' : 's'} at or below branch reorder level</p>
              </div>
              <div className="owner-inv-controls">
                <label className="owner-inv-select">
                  <Building2 size={13} />
                  <select value={lowStockBranchFilter} onChange={(event) => setLowStockBranchFilter(event.target.value)} aria-label="Filter low stock alerts by branch">
                    <option>All branches</option>
                    {branchDirectory.map((branch) => <option key={branch.id}>{branch.name}</option>)}
                  </select>
                  <ChevronDown size={13} />
                </label>
                <button type="button" className="owner-inv-secondary-btn" onClick={() => setActiveSection('Stock Transfers')}>
                  <ArrowRightLeft size={13} /> Transfer stock
                </button>
                {canManageStock && <button type="button" className="owner-inv-primary-btn" onClick={() => setActiveSection('Stock Receiving')}>
                  <ArrowDownToLine size={13} /> Receive stock
                </button>}
              </div>
            </header>
            <div className="owner-inv-table-scroll">
              <table className="owner-inv-table">
                <thead>
                  <tr><th>Branch</th><th>Medicine</th><th>Available</th><th>Reorder level</th><th>Shortfall</th><th>Status</th><th className="owner-inv-actions-col">Action</th></tr>
                </thead>
                <tbody>
                  {filteredLowAlerts.map((alert) => (
                    <tr key={alert.id}>
                      <td><b>{alert.branch}</b></td>
                      <td>{alert.medicine}</td>
                      <td><strong>{alert.available}</strong> units</td>
                      <td>{alert.reorderAt} units</td>
                      <td>{Math.max(0, alert.reorderAt - alert.available)} units</td>
                      <td><span className={`owner-inv-pill ${alert.status === 'Out of stock' ? 'owner-inv-pill--danger' : 'owner-inv-pill--amber'}`}>{alert.status}</span></td>
                      <td className="owner-inv-actions-col"><button type="button" className="owner-inv-detail-btn" onClick={() => openMedicineStockDetails(alert.medicine)}>Inspect</button></td>
                    </tr>
                  ))}
                  {filteredLowAlerts.length === 0 && (
                    <tr><td colSpan={7} className="owner-inv-empty-cell">No low-stock alerts for this branch filter.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {isOwner && <section className="owner-inv-panel" aria-label="Branch Restock Requests">
            <header className="owner-inv-panel-header">
              <div><h2>Branch Restock Requests</h2><p>Review restock requests submitted by branch teams</p></div>
              <span className="owner-inv-badge-count">{pendingRestocks.length} pending</span>
            </header>
            <div className="owner-inv-approval-list">
              {scopedRestockRequests.map((request) => (
                <article key={request.id} className="owner-inv-approval-item">
                  <div>
                    <span className={`owner-inv-tag ${request.status === 'Pending' ? 'owner-inv-tag--amber' : 'owner-inv-tag--green'}`}>{request.status}</span>
                    <b>{request.medicine} · {request.quantity} units</b>
                    <small>{request.branch} · Requested by {request.requestedBy}{request.notes ? ` · ${request.notes}` : ''}</small>
                  </div>
                  {request.status === 'Pending' && (
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleRestockStatus(request, 'Purchase submitted')}><Check size={13} /> Approve restock</button>
                    </div>
                  )}
                </article>
              ))}
              {scopedRestockRequests.length === 0 && <p className="owner-inv-empty-state">No branch restock requests submitted.</p>}
            </div>
          </section>}
        </div>
      )}

      {activeSection === 'Expiry Management' && (
        <div className="owner-inv-details-stack">
          <ExpiryManagement onNavigateBack={() => setActiveSection('Medicine Categories & Batches')} />
          <section className="owner-inv-panel" aria-label="Damaged and expired stock reports">
            <header className="owner-inv-panel-header">
              <div><h2>Damaged &amp; Expired Issue Reports</h2><p>Branch reports awaiting Owner review</p></div>
              <div className="owner-inv-approval-actions">
                {(canManageStock || user?.role === 'PHARMACIST') && <button type="button" className="owner-inv-primary-btn" onClick={() => { setIsIssueFormOpen((open) => !open); setIssueFormError('') }}>
                  <CircleAlert size={13} /> {isIssueFormOpen ? 'Cancel report' : 'Report damaged / expired'}
                </button>}
                <span className="owner-inv-badge-count">{openIssues.length} open</span>
              </div>
            </header>
            {isIssueFormOpen && <form className="owner-inv-issue-form" onSubmit={handleIssueReportSubmit}>
              <label>Branch
                <select value={issueBranchId} onChange={(event) => { setIssueBranchId(event.target.value); setIssueBatchId('') }} required>
                  <option value="">Select branch</option>
                  {branchDirectory.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
              <label>Issue type
                <select value={issueKind} onChange={(event) => { setIssueKind(event.target.value as 'Damaged' | 'Expired'); setIssueBatchId('') }}>
                  <option value="Damaged">Damaged</option>
                  <option value="Expired">Expired</option>
                </select>
              </label>
              <label>Batch
                <select value={issueBatchId} onChange={(event) => setIssueBatchId(event.target.value)} required>
                  <option value="">Select eligible batch</option>
                  {issueReportBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.medicine} · {batch.batchNumber} · {batch.quantity} on hand</option>)}
                </select>
              </label>
              <label>Quantity
                <input type="number" min="1" max={issueReportBatches.find((batch) => batch.id === issueBatchId)?.quantity} step="1" value={issueQuantity} onChange={(event) => setIssueQuantity(event.target.value)} required />
              </label>
              <label className="owner-inv-issue-notes">Notes
                <input value={issueNotes} onChange={(event) => setIssueNotes(event.target.value)} maxLength={2000} placeholder="Describe the damage or expiry issue" required />
              </label>
              {issueFormError && <p className="owner-inv-issue-error" role="alert">{issueFormError}</p>}
              <button type="submit" className="owner-inv-approve-btn"><Check size={13} /> Submit report</button>
            </form>}
            <div className="owner-inv-approval-list">
              {scopedIssueReports.map((report) => (
                <article key={report.id} className="owner-inv-approval-item">
                  <div>
                    <span className={`owner-inv-tag ${report.status === 'Reported' ? 'owner-inv-tag--danger' : 'owner-inv-tag--green'}`}>{report.kind} · {report.status}</span>
                    <b>{report.medicine} · Batch {report.batchNumber} ({report.quantity} units)</b>
                    <small>{report.branch} · Reported by {report.reportedBy} · {report.notes}</small>
                  </div>
                  {isOwner && report.status === 'Reported' && (
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleIssueReviewed(report)}><Check size={13} /> Mark reviewed</button>
                    </div>
                  )}
                </article>
              ))}
              {scopedIssueReports.length === 0 && <p className="owner-inv-empty-state">No damaged or expired stock issue reports.</p>}
            </div>
          </section>
        </div>
      )}

      {activeSection === 'Stock Receiving' && canManageStock && (
        <StockReceiving initialMode="Receive stock" onNavigateBack={() => setActiveSection('Medicine Categories & Batches')} />
      )}

      {activeSection === 'Stock Adjustments' && canManageStock && (
        <div className="owner-inv-details-stack">
          <section className="owner-inv-panel" aria-label="Stock adjustment approval queue">
            <header className="owner-inv-panel-header owner-inv-panel-header--wrap">
              <div>
                <h2>{isOwner ? 'Stock Adjustment Requests' : 'Stock Adjustment History'}</h2>
                <p>{isOwner ? 'Review physical count discrepancies and approve or reject inventory adjustments' : 'Submit stock corrections with a reason; each request awaits Owner review before stock changes.'}</p>
              </div>
              <div className="owner-inv-controls">
                <label className="owner-inv-select">
                  <SlidersHorizontal size={13} />
                  <select value={adjustmentStatusFilter} onChange={(event) => setAdjustmentStatusFilter(event.target.value)} aria-label="Filter adjustment requests by status">
                    <option value="Pending">Pending ({pendingAdjustments.length})</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="All">All requests</option>
                  </select>
                  <ChevronDown size={13} />
                </label>
              </div>
            </header>
            <div className="owner-inv-approval-list">
              {filteredAdjustments.map((request) => (
                <article key={request.id} className="owner-inv-approval-item">
                  <div>
                    <span className={`owner-inv-tag ${request.status === 'Pending' ? 'owner-inv-tag--amber' : request.status === 'Approved' ? 'owner-inv-tag--green' : 'owner-inv-tag--danger'}`}>{request.status}</span>
                    <b>{request.medicine} · Batch {request.batchNumber}</b>
                    <small>{request.branch} · System: {request.currentQuantity} → Proposed: {request.proposedQuantity} · {request.reason} · By {request.requestedBy}{request.notes ? ` · ${request.notes}` : ''}</small>
                  </div>
                  {isOwner && request.status === 'Pending' && (
                    <div className="owner-inv-approval-actions">
                      <button type="button" className="owner-inv-approve-btn" onClick={() => handleAdjustmentReview(request, 'Approved')}><Check size={13} /> Approve</button>
                      <button type="button" className="owner-inv-reject-btn" onClick={() => handleAdjustmentReview(request, 'Rejected')}><X size={13} /> Reject</button>
                    </div>
                  )}
                  {!isOwner && request.status === 'Pending' && <span className="owner-inv-tag owner-inv-tag--amber">Awaiting Owner review</span>}
                </article>
              ))}
              {filteredAdjustments.length === 0 && <p className="owner-inv-empty-state">No {adjustmentStatusFilter.toLowerCase()} stock adjustment requests.</p>}
            </div>
          </section>

          <StockReceiving initialMode="Stock adjustment" onNavigateBack={() => setActiveSection('Medicine Categories & Batches')} />
        </div>
      )}

      {activeSection === 'Stock Transfers' && (
        <StockTransfers onNavigateHome={() => setActiveSection('Inventory Overview')} />
      )}

      {activeSection === 'Stock Movement History' && (
        <section className="owner-inv-panel" aria-label="Combined stock movement history">
          <header className="owner-inv-panel-header owner-inv-panel-header--wrap">
            <div>
              <h2>{isOwner ? 'Stock Movement History (All Branches)' : 'Branch Stock Movement History'}</h2>
              <p>{filteredMovements.length} of {scopedMovements.length} recorded stock movements</p>
            </div>
            <div className="owner-inv-controls">
              <label className="owner-inv-search"><Search size={14} /><input value={movementQuery} onChange={(event) => setMovementQuery(event.target.value)} placeholder="Search medicine, batch, ref..." aria-label="Search stock movement history" /></label>
              <label className="owner-inv-select"><Building2 size={13} /><select value={movementBranchFilter} onChange={(event) => setMovementBranchFilter(event.target.value)} aria-label="Filter movement history by branch"><option>All branches</option>{branchDirectory.map((branch) => <option key={branch.id}>{branch.name}</option>)}</select><ChevronDown size={13} /></label>
              <label className="owner-inv-select"><select value={movementDirectionFilter} onChange={(event) => setMovementDirectionFilter(event.target.value as 'All' | 'Incoming' | 'Outgoing')} aria-label="Filter by movement direction"><option value="All">All directions</option><option value="Incoming">Incoming</option><option value="Outgoing">Outgoing</option></select><ChevronDown size={13} /></label>
              <label className="owner-inv-select"><select value={movementTypeFilter} onChange={(event) => setMovementTypeFilter(event.target.value)} aria-label="Filter by movement type"><option>All types</option><option>Received</option><option>Sale</option><option>Transfer in</option><option>Transfer out</option><option>Adjustment</option></select><ChevronDown size={13} /></label>
              <button type="button" className="owner-inv-primary-btn" onClick={exportMovementsCsv}><Download size={13} /> Export CSV</button>
            </div>
          </header>
          <div className="owner-inv-table-scroll">
            <table className="owner-inv-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Branch</th>
                  <th>Direction</th>
                  <th>Type</th>
                  <th>Medicine</th>
                  <th>Batch</th>
                  <th>Qty</th>
                  <th>Reference</th>
                  <th>Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td><span className="owner-inv-date"><Clock3 size={12} />{formatTimestamp(movement.createdAt, timeZone, { dateStyle: 'medium' })}</span></td>
                    <td>{movement.branch}</td>
                    <td><span className={`owner-inv-pill ${movement.direction === 'Incoming' ? 'owner-inv-pill--green' : 'owner-inv-pill--danger'}`}>{movement.direction}</span></td>
                    <td><span className="owner-inv-cat-chip">{movement.kind}</span></td>
                    <td><b>{movement.medicine}</b></td>
                    <td><code>{movement.batchNumber}</code></td>
                    <td><strong className={movement.direction === 'Incoming' ? 'owner-inv-qty--in' : 'owner-inv-qty--out'}>{movement.direction === 'Incoming' ? '+' : '-'}{movement.quantity}</strong></td>
                    <td>{movement.reference}</td>
                    <td>{movement.recordedBy}</td>
                  </tr>
                ))}
                {filteredMovements.length === 0 && (
                  <tr><td colSpan={9} className="owner-inv-empty-cell">No stock movements match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  )
}

export default OwnerInventoryModule
