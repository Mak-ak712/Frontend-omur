export interface PharmacyBatch {
  id: string
  branchId: string
  branch: string
  medicine: string
  batchNumber: string
  manufacturingDate?: string
  expiryDate: string
  quantity: number
  reviewed?: boolean
}

export interface DispensingItem {
  medicine: string
  quantity: number
  batchId: string
  batchNumber: string
  price: number
}

export interface DispensingHandoff {
  id: string
  prescriptionId?: string
  branchId: string
  patient: string
  items: DispensingItem[]
  status: 'Awaiting payment' | 'Paid'
  createdAt: string
  saleReference?: string
}

export interface PharmacyInventoryReport {
  id: string
  branchId: string
  branch: string
  medicine: string
  batchId: string
  batchNumber: string
  kind: 'Damaged' | 'Expired'
  quantity: number
  notes: string
  reportedBy: string
  createdAt: string
  status: 'Reported' | 'Reviewed'
}

export interface RestockRequest {
  id: string
  branchId: string
  branch: string
  medicine: string
  quantity: number
  notes: string
  requestedBy: string
  createdAt: string
  status: 'Pending' | 'Purchase submitted' | 'Received'
}

export interface StockAdjustmentRequest {
  id: string
  branchId: string
  branch: string
  batchId: string
  batchNumber: string
  medicine: string
  currentQuantity: number
  proposedQuantity: number
  reason: string
  notes: string
  requestedBy: string
  createdAt: string
  status: 'Pending' | 'Approved' | 'Rejected'
  reviewedBy?: string
  reviewedAt?: string
}

export interface StockMovement {
  id: string
  branchId: string
  branch: string
  medicine: string
  batchNumber: string
  direction: 'Incoming' | 'Outgoing'
  kind: 'Received' | 'Sale' | 'Transfer in' | 'Transfer out' | 'Adjustment'
  quantity: number
  reference: string
  notes: string
  recordedBy: string
  createdAt: string
}

export interface StockTransferRecord {
  id: number
  reference: string
  medicine: string
  from: string
  to: string
  quantity: number
  date: string
  status: 'Pending' | 'Approved' | 'Completed' | 'Rejected'
  notes: string
  requesterId?: string
}

export interface MedicineCategoryRecord {
  id: number
  name: string
  description: string
}

export interface CatalogMedicineRecord {
  id: number
  name: string
  category: string
  price: number
  stock: number
  reorderAt: number
  dosageInstructions?: string
  usageInstructions?: string
  imageUrl?: string | null
}

const BATCHES_KEY = 'omur.pharmacy-batches.v1'
const HANDOFFS_KEY = 'omur.dispensing-handoffs.v1'
const REPORTS_KEY = 'omur.pharmacy-inventory-reports.v1'
const RESTOCK_KEY = 'omur.pharmacy-restock-requests.v1'
const ADJUSTMENTS_KEY = 'omur.stock-adjustment-requests.v1'
const MOVEMENTS_KEY = 'omur.stock-movements.v1'
const CATEGORIES_KEY = 'omur.categories.v1'
const TRANSFERS_KEY = 'omur.transfers.v1'
const UPDATE_EVENT = 'omur:pharmacy-inventory-updated'

export const DEFAULT_CATEGORIES: MedicineCategoryRecord[] = [
  { id: 1, name: 'Painkillers', description: 'Medicines for pain relief and fever management' },
  { id: 2, name: 'Antibiotics', description: 'Prescription medicines for bacterial infections' },
  { id: 3, name: 'Vitamins', description: 'Nutritional supplements and wellness products' },
]

export const DEFAULT_CATALOG_RECORDS: CatalogMedicineRecord[] = [
  { id: 1, name: 'Paracetamol 500mg Tablets', category: 'Pain relief', price: 1.5, stock: 500, reorderAt: 100 },
  { id: 2, name: 'Amoxicillin 250mg Capsules', category: 'Antibiotic', price: 2, stock: 320, reorderAt: 80 },
  { id: 3, name: 'Vitamin C 1000mg', category: 'Vitamins', price: 3, stock: 200, reorderAt: 60 },
  { id: 4, name: 'Cough Relief Syrup 100ml', category: 'Cold & flu', price: 4.25, stock: 34, reorderAt: 50 },
  { id: 5, name: 'Ibuprofen 200mg Tablets', category: 'Pain relief', price: 1.8, stock: 0, reorderAt: 80 },
]

export const DEFAULT_CATALOG_MEDICINES = [
  'Paracetamol 500mg Tablets',
  'Amoxicillin 250mg Capsules',
  'Vitamin C 1000mg',
  'Cough Relief Syrup 100ml',
  'Ibuprofen 200mg Tablets',
  'Loratadine 10mg Tablets',
]

export function getCatalogMedicines(): CatalogMedicineRecord[] {
  const stored = localStorage.getItem('omur.medicines.v1')
  if (!stored) return DEFAULT_CATALOG_RECORDS
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((item): item is CatalogMedicineRecord =>
        typeof item === 'object' && item !== null &&
        'id' in item && typeof item.id === 'number' &&
        'name' in item && typeof item.name === 'string' &&
        'category' in item && typeof item.category === 'string' &&
        'price' in item && typeof item.price === 'number' &&
        'stock' in item && typeof item.stock === 'number' &&
        'reorderAt' in item && typeof item.reorderAt === 'number' &&
        (!('dosageInstructions' in item) || typeof item.dosageInstructions === 'string') &&
        (!('usageInstructions' in item) || typeof item.usageInstructions === 'string'),
      )
      if (valid.length > 0) return valid
    }
  } catch (error) {
    console.warn('Could not read catalog medicines; using defaults.', error)
  }
  return DEFAULT_CATALOG_RECORDS
}

export function saveCatalogMedicines(medicines: CatalogMedicineRecord[]) {
  localStorage.setItem('omur.medicines.v1', JSON.stringify(medicines))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function getCatalogMedicineNames(): string[] {
  const stored = localStorage.getItem('omur.medicines.v1')
  if (!stored) return DEFAULT_CATALOG_MEDICINES
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed)) {
      const names = parsed
        .filter((item): item is { name: string } => typeof item === 'object' && item !== null && 'name' in item && typeof item.name === 'string' && item.name.trim().length > 0)
        .map((item) => item.name)
      if (names.length > 0) return names
    }
  } catch (error) {
    console.warn('Could not read catalog medicines; using defaults.', error)
  }
  return DEFAULT_CATALOG_MEDICINES
}

const dateFromToday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const initialBatches: PharmacyBatch[] = [
  { id: 'main-b001', branchId: 'main', branch: 'Main Branch', medicine: 'Paracetamol 500mg Tablets', batchNumber: 'B001', expiryDate: dateFromToday(230), quantity: 140 },
  { id: 'main-b005', branchId: 'main', branch: 'Main Branch', medicine: 'Amoxicillin 250mg Capsules', batchNumber: 'B005', expiryDate: dateFromToday(115), quantity: 80 },
  { id: 'main-b006', branchId: 'main', branch: 'Main Branch', medicine: 'Vitamin C 1000mg', batchNumber: 'B006', expiryDate: dateFromToday(160), quantity: 65 },
  { id: 'main-b004', branchId: 'main', branch: 'Main Branch', medicine: 'Cough Relief Syrup 100ml', batchNumber: 'B004', expiryDate: dateFromToday(12), quantity: 34 },
  { id: 'main-b007', branchId: 'main', branch: 'Main Branch', medicine: 'Ibuprofen 200mg Tablets', batchNumber: 'B007', expiryDate: dateFromToday(190), quantity: 0 },
  { id: 'main-b016', branchId: 'main', branch: 'Main Branch', medicine: 'Loratadine 10mg Tablets', batchNumber: 'B016', expiryDate: dateFromToday(180), quantity: 120 },
  { id: 'main-b019', branchId: 'main', branch: 'Main Branch', medicine: 'Vitamin C 1000mg', batchNumber: 'B019', expiryDate: dateFromToday(-8), quantity: 4 },
  { id: 'north-b008', branchId: 'north', branch: 'Branch North', medicine: 'Paracetamol 500mg Tablets', batchNumber: 'B008', expiryDate: dateFromToday(210), quantity: 120 },
  { id: 'north-b009', branchId: 'north', branch: 'Branch North', medicine: 'Amoxicillin 250mg Capsules', batchNumber: 'B009', expiryDate: dateFromToday(28), quantity: 90 },
  { id: 'north-b010', branchId: 'north', branch: 'Branch North', medicine: 'Vitamin C 1000mg', batchNumber: 'B010', expiryDate: dateFromToday(23), quantity: 75 },
  { id: 'north-b011', branchId: 'north', branch: 'Branch North', medicine: 'Cough Relief Syrup 100ml', batchNumber: 'B011', expiryDate: dateFromToday(12), quantity: 22 },
  { id: 'north-b017', branchId: 'north', branch: 'Branch North', medicine: 'Loratadine 10mg Tablets', batchNumber: 'B017', expiryDate: dateFromToday(175), quantity: 90 },
  { id: 'south-b012', branchId: 'south', branch: 'Branch South', medicine: 'Paracetamol 500mg Tablets', batchNumber: 'B012', expiryDate: dateFromToday(200), quantity: 80 },
  { id: 'south-b013', branchId: 'south', branch: 'Branch South', medicine: 'Amoxicillin 250mg Capsules', batchNumber: 'B013', expiryDate: dateFromToday(150), quantity: 65 },
  { id: 'south-b014', branchId: 'south', branch: 'Branch South', medicine: 'Vitamin C 1000mg', batchNumber: 'B014', expiryDate: dateFromToday(-12), quantity: 0 },
  { id: 'south-b015', branchId: 'south', branch: 'Branch South', medicine: 'Cough Relief Syrup 100ml', batchNumber: 'B015', expiryDate: dateFromToday(110), quantity: 18 },
  { id: 'south-b018', branchId: 'south', branch: 'Branch South', medicine: 'Loratadine 10mg Tablets', batchNumber: 'B018', expiryDate: dateFromToday(130), quantity: 60 },
]

const initialInventoryReports: PharmacyInventoryReport[] = [
  {
    id: 'IR-2026-001',
    branchId: 'main',
    branch: 'Main Branch',
    medicine: 'Vitamin C 1000mg',
    batchId: 'main-b019',
    batchNumber: 'B019',
    kind: 'Expired',
    quantity: 4,
    notes: 'Expired batch quarantined from shelf for Owner review.',
    reportedBy: 'Main Branch Inventory',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    status: 'Reported',
  },
]

const initialRestockRequests: RestockRequest[] = [
  {
    id: 'RR-2026-001',
    branchId: 'north',
    branch: 'Branch North',
    medicine: 'Cough Relief Syrup 100ml',
    quantity: 80,
    notes: 'Below branch reorder threshold (22 units remaining).',
    requestedBy: 'North Inventory Staff',
    createdAt: new Date(Date.now() - 43200000).toISOString(),
    status: 'Pending',
  },
]

const initialAdjustmentRequests: StockAdjustmentRequest[] = [
  {
    id: 'SA-2026-001',
    branchId: 'south',
    branch: 'Branch South',
    batchId: 'south-b015',
    batchNumber: 'B015',
    medicine: 'Cough Relief Syrup 100ml',
    currentQuantity: 18,
    proposedQuantity: 16,
    reason: 'Damaged goods',
    notes: 'Two bottles damaged during shelf restocking.',
    requestedBy: 'South Inventory Staff',
    createdAt: new Date(Date.now() - 21600000).toISOString(),
    status: 'Pending',
  },
]

const initialStockMovements: StockMovement[] = [
  {
    id: 'SM-2026-001',
    branchId: 'main',
    branch: 'Main Branch',
    medicine: 'Paracetamol 500mg Tablets',
    batchNumber: 'B001',
    direction: 'Incoming',
    kind: 'Received',
    quantity: 140,
    reference: 'PO-2026-041',
    notes: 'Pharma Co. delivery verified',
    recordedBy: 'Main Inventory Staff',
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
  },
  {
    id: 'SM-2026-002',
    branchId: 'north',
    branch: 'Branch North',
    medicine: 'Amoxicillin 250mg Capsules',
    batchNumber: 'B009',
    direction: 'Incoming',
    kind: 'Received',
    quantity: 90,
    reference: 'PO-2026-040',
    notes: 'MedSupply PLC delivery verified',
    recordedBy: 'North Inventory Staff',
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: 'SM-2026-003',
    branchId: 'north',
    branch: 'Branch North',
    medicine: 'Vitamin C 1000mg',
    batchNumber: 'B010',
    direction: 'Outgoing',
    kind: 'Transfer out',
    quantity: 25,
    reference: 'TR-2026-016',
    notes: 'Transfer to Main Branch',
    recordedBy: 'Sara Mamo',
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: 'SM-2026-004',
    branchId: 'main',
    branch: 'Main Branch',
    medicine: 'Vitamin C 1000mg',
    batchNumber: 'B010',
    direction: 'Incoming',
    kind: 'Transfer in',
    quantity: 25,
    reference: 'TR-2026-016',
    notes: 'Transfer from Branch North',
    recordedBy: 'Sara Mamo',
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
]

const initialStockTransfers: StockTransferRecord[] = [
  { id: 1, reference: 'TR-2026-018', medicine: 'Paracetamol 500mg Tablets', from: 'Main Branch', to: 'Branch North', quantity: 50, date: dateFromToday(-1), status: 'Pending', notes: 'Restock fast-moving items' },
  { id: 2, reference: 'TR-2026-017', medicine: 'Amoxicillin 250mg Capsules', from: 'Main Branch', to: 'Branch South', quantity: 30, date: dateFromToday(-2), status: 'Approved', notes: '' },
  { id: 3, reference: 'TR-2026-016', medicine: 'Vitamin C 1000mg', from: 'Branch North', to: 'Main Branch', quantity: 25, date: dateFromToday(-5), status: 'Completed', notes: '' },
]

function isRecordArray<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard)
}

function readList<T>(key: string, guard: (item: unknown) => item is T, fallback: T[] = []): T[] {
  const stored = localStorage.getItem(key)
  if (!stored) return fallback
  try {
    const parsed: unknown = JSON.parse(stored)
    if (isRecordArray(parsed, guard)) return parsed
    console.warn(`Stored pharmacy data in ${key} has an unexpected shape; using defaults.`)
  } catch (error) {
    console.warn(`Could not read pharmacy data in ${key}; using defaults.`, error)
  }
  return fallback
}

const isBatch = (value: unknown): value is PharmacyBatch => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'branch' in value && typeof value.branch === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'batchNumber' in value && typeof value.batchNumber === 'string' &&
  'expiryDate' in value && typeof value.expiryDate === 'string' &&
  'quantity' in value && typeof value.quantity === 'number' && value.quantity >= 0

const isHandoff = (value: unknown): value is DispensingHandoff => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'patient' in value && typeof value.patient === 'string' &&
  'items' in value && Array.isArray(value.items) && value.items.every((item) =>
    typeof item === 'object' && item !== null &&
    'medicine' in item && typeof item.medicine === 'string' &&
    'quantity' in item && typeof item.quantity === 'number' && item.quantity > 0 &&
    'batchId' in item && typeof item.batchId === 'string' &&
    'batchNumber' in item && typeof item.batchNumber === 'string' &&
    'price' in item && typeof item.price === 'number') &&
  'status' in value && (value.status === 'Awaiting payment' || value.status === 'Paid') &&
  'createdAt' in value && typeof value.createdAt === 'string'

const isReport = (value: unknown): value is PharmacyInventoryReport => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'kind' in value && (value.kind === 'Damaged' || value.kind === 'Expired') &&
  'quantity' in value && typeof value.quantity === 'number'

const isRestockRequest = (value: unknown): value is RestockRequest => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'quantity' in value && typeof value.quantity === 'number' &&
  'status' in value && ['Pending', 'Purchase submitted', 'Received'].includes(String(value.status))

const isStockAdjustmentRequest = (value: unknown): value is StockAdjustmentRequest => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'branch' in value && typeof value.branch === 'string' &&
  'batchId' in value && typeof value.batchId === 'string' &&
  'batchNumber' in value && typeof value.batchNumber === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'currentQuantity' in value && typeof value.currentQuantity === 'number' &&
  'proposedQuantity' in value && typeof value.proposedQuantity === 'number' &&
  'reason' in value && typeof value.reason === 'string' &&
  'requestedBy' in value && typeof value.requestedBy === 'string' &&
  'status' in value && ['Pending', 'Approved', 'Rejected'].includes(String(value.status))

const isStockMovement = (value: unknown): value is StockMovement => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'string' &&
  'branchId' in value && typeof value.branchId === 'string' &&
  'branch' in value && typeof value.branch === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'batchNumber' in value && typeof value.batchNumber === 'string' &&
  'direction' in value && (value.direction === 'Incoming' || value.direction === 'Outgoing') &&
  'kind' in value && ['Received', 'Sale', 'Transfer in', 'Transfer out', 'Adjustment'].includes(String(value.kind)) &&
  'quantity' in value && typeof value.quantity === 'number' && value.quantity > 0 &&
  'reference' in value && typeof value.reference === 'string' &&
  'recordedBy' in value && typeof value.recordedBy === 'string' &&
  'createdAt' in value && typeof value.createdAt === 'string'

export function getPharmacyBatches() {
  return readList(BATCHES_KEY, isBatch, initialBatches)
}

export function savePharmacyBatches(batches: PharmacyBatch[]) {
  localStorage.setItem(BATCHES_KEY, JSON.stringify(batches))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function getDispensingHandoffs() {
  return readList(HANDOFFS_KEY, isHandoff)
}

export function saveDispensingHandoffs(handoffs: DispensingHandoff[]) {
  localStorage.setItem(HANDOFFS_KEY, JSON.stringify(handoffs))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function completeDispensingHandoff(id: string, saleReference: string) {
  const handoffs = getDispensingHandoffs()
  const handoff = handoffs.find((item) => item.id === id && item.status === 'Awaiting payment')
  if (!handoff) throw new Error('This dispensing handoff is no longer awaiting payment.')
  saveDispensingHandoffs(handoffs.map((item) => item.id === id
    ? { ...item, status: 'Paid', saleReference }
    : item))
  if (handoff.prescriptionId) {
    const stored = localStorage.getItem('omur.prescriptions.v1')
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (Array.isArray(parsed)) {
        const updated = parsed.map((item) => {
          if (typeof item !== 'object' || item === null || !('id' in item) || item.id !== handoff.prescriptionId) return item
          return { ...item, status: 'Dispensed' }
        })
        localStorage.setItem('omur.prescriptions.v1', JSON.stringify(updated))
        window.dispatchEvent(new Event(UPDATE_EVENT))
      }
    }
  }
}

export function getInventoryReports() {
  return readList(REPORTS_KEY, isReport, initialInventoryReports)
}

export function submitInventoryReport(report: Omit<PharmacyInventoryReport, 'id' | 'createdAt' | 'status'>) {
  const item: PharmacyInventoryReport = { ...report, id: `IR-${Date.now()}`, createdAt: new Date().toISOString(), status: 'Reported' }
  const reports = [item, ...getInventoryReports()]
  localStorage.setItem(REPORTS_KEY, JSON.stringify(reports))
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return item
}

export function updateInventoryReportStatus(id: string, status: PharmacyInventoryReport['status']) {
  const reports = getInventoryReports()
  if (!reports.some((report) => report.id === id)) throw new Error('The inventory report could not be found.')
  const next = reports.map((report) => report.id === id ? { ...report, status } : report)
  localStorage.setItem(REPORTS_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function getRestockRequests() {
  return readList(RESTOCK_KEY, isRestockRequest, initialRestockRequests)
}

export function submitRestockRequest(request: Omit<RestockRequest, 'id' | 'createdAt' | 'status'>) {
  const item: RestockRequest = { ...request, id: `RR-${Date.now()}`, createdAt: new Date().toISOString(), status: 'Pending' }
  const requests = [item, ...getRestockRequests()]
  localStorage.setItem(RESTOCK_KEY, JSON.stringify(requests))
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return item
}

export function updateRestockRequestStatus(id: string, status: RestockRequest['status']) {
  const requests = getRestockRequests()
  if (!requests.some((request) => request.id === id)) throw new Error('The restock request could not be found.')
  const next = requests.map((request) => request.id === id ? { ...request, status } : request)
  localStorage.setItem(RESTOCK_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function getStockAdjustmentRequests() {
  return readList(ADJUSTMENTS_KEY, isStockAdjustmentRequest, initialAdjustmentRequests)
}

export function submitStockAdjustmentRequests(
  requests: readonly Omit<StockAdjustmentRequest, 'id' | 'createdAt' | 'status' | 'reviewedBy' | 'reviewedAt'>[],
) {
  const createdAt = new Date().toISOString()
  const items = requests.map((request, index): StockAdjustmentRequest => ({
    ...request,
    id: `SA-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt,
    status: 'Pending',
  }))
  const next = [...items, ...getStockAdjustmentRequests()]
  localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return items
}

export function getStockMovements(): StockMovement[] {
  return readList(MOVEMENTS_KEY, isStockMovement, initialStockMovements)
}

export function recordStockMovements(
  movements: readonly Omit<StockMovement, 'id' | 'createdAt'>[],
) {
  if (movements.length === 0) return []
  const createdAt = new Date().toISOString()
  const items = movements.map((movement, index): StockMovement => ({
    ...movement,
    id: `SM-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt,
  }))
  const next = [...items, ...getStockMovements()]
  localStorage.setItem(MOVEMENTS_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return items
}

export function reviewStockAdjustmentRequest(
  id: string,
  status: Extract<StockAdjustmentRequest['status'], 'Approved' | 'Rejected'>,
  reviewedBy: string,
) {
  const requests = getStockAdjustmentRequests()
  const request = requests.find((item) => item.id === id && item.status === 'Pending')
  if (!request) throw new Error('This stock adjustment request is no longer pending.')

  if (status === 'Approved') {
    const batches = getPharmacyBatches()
    const batch = batches.find((item) => item.id === request.batchId && item.branchId === request.branchId)
    if (!batch || batch.quantity !== request.currentQuantity) {
      throw new Error('The batch quantity changed after this request; reconcile the stock and submit a new request.')
    }
    savePharmacyBatches(batches.map((item) => item.id === batch.id
      ? { ...item, quantity: request.proposedQuantity }
      : item))
    const delta = request.proposedQuantity - request.currentQuantity
    if (delta !== 0) {
      recordStockMovements([{
        branchId: request.branchId,
        branch: request.branch,
        medicine: request.medicine,
        batchNumber: request.batchNumber,
        direction: delta > 0 ? 'Incoming' : 'Outgoing',
        kind: 'Adjustment',
        quantity: Math.abs(delta),
        reference: request.id,
        notes: `${request.reason}${request.notes ? ` · ${request.notes}` : ''}`,
        recordedBy: `${request.requestedBy} (approved by ${reviewedBy})`,
      }])
    }
  }

  const next = requests.map((item) => item.id === id
    ? { ...item, status, reviewedBy, reviewedAt: new Date().toISOString() }
    : item)
  localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

const isCategory = (value: unknown): value is MedicineCategoryRecord => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' &&
  'name' in value && typeof value.name === 'string' &&
  'description' in value && typeof value.description === 'string'

export function getMedicineCategories(): MedicineCategoryRecord[] {
  return readList(CATEGORIES_KEY, isCategory, DEFAULT_CATEGORIES)
}

export function saveMedicineCategories(categories: MedicineCategoryRecord[]) {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

const isTransferRecord = (value: unknown): value is StockTransferRecord => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' &&
  'reference' in value && typeof value.reference === 'string' &&
  'medicine' in value && typeof value.medicine === 'string' &&
  'from' in value && typeof value.from === 'string' &&
  'to' in value && typeof value.to === 'string' &&
  'quantity' in value && typeof value.quantity === 'number' &&
  'status' in value && ['Pending', 'Approved', 'Completed', 'Rejected'].includes(String(value.status))

export function getStockTransfers(): StockTransferRecord[] {
  return readList(TRANSFERS_KEY, isTransferRecord, initialStockTransfers)
}

export function saveStockTransfers(transfers: StockTransferRecord[]) {
  localStorage.setItem(TRANSFERS_KEY, JSON.stringify(transfers))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToPharmacyInventory(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
