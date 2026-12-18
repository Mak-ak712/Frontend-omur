import { apiRequest, isApiRecord } from './client.ts'
import type {
  PharmacyBatch,
  PharmacyInventoryReport,
  RestockRequest,
  StockAdjustmentRequest,
  StockMovement,
} from '../storage/pharmacyInventory.ts'

export interface InventorySnapshot {
  batches: PharmacyBatch[]
  movements: StockMovement[]
  adjustments: StockAdjustmentRequest[]
  reports: PharmacyInventoryReport[]
  restockRequests: RestockRequest[]
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseBatch(value: unknown): PharmacyBatch {
  if (
    !isApiRecord(value) ||
    !isString(value.id) ||
    !isString(value.branchId) ||
    !isString(value.branch) ||
    !isString(value.medicine) ||
    !isString(value.batchNumber) ||
    !('manufacturingDate' in value) ||
    (value.manufacturingDate !== null && !isString(value.manufacturingDate)) ||
    !isString(value.expiryDate) ||
    !isNumber(value.quantity) ||
    typeof value.reviewed !== 'boolean'
  ) throw new Error('The server returned an invalid inventory batch.')

  return { ...value, id: value.id, branchId: value.branchId, branch: value.branch, medicine: value.medicine,
    batchNumber: value.batchNumber,
    ...(isString(value.manufacturingDate) ? { manufacturingDate: value.manufacturingDate } : {}),
    expiryDate: value.expiryDate, quantity: value.quantity, reviewed: value.reviewed }
}

function parseMovement(value: unknown): StockMovement {
  if (
    !isApiRecord(value) ||
    !isString(value.id) ||
    !isString(value.branchId) ||
    !isString(value.branch) ||
    !isString(value.medicine) ||
    !isString(value.batchNumber) ||
    (value.direction !== 'Incoming' && value.direction !== 'Outgoing') ||
    !['Received', 'Sale', 'Transfer in', 'Transfer out', 'Adjustment'].includes(String(value.kind)) ||
    !isNumber(value.quantity) ||
    !isString(value.reference) ||
    !isString(value.notes) ||
    !isString(value.recordedBy) ||
    !isString(value.createdAt)
  ) throw new Error('The server returned an invalid stock movement.')

  return {
    id: value.id,
    branchId: value.branchId,
    branch: value.branch,
    medicine: value.medicine,
    batchNumber: value.batchNumber,
    direction: value.direction,
    kind: value.kind as StockMovement['kind'],
    quantity: value.quantity,
    reference: value.reference,
    notes: value.notes,
    recordedBy: value.recordedBy,
    createdAt: value.createdAt,
  }
}

function parseAdjustment(value: unknown): StockAdjustmentRequest {
  if (
    !isApiRecord(value) ||
    !isString(value.id) ||
    !isString(value.branchId) ||
    !isString(value.branch) ||
    !isString(value.batchId) ||
    !isString(value.batchNumber) ||
    !isString(value.medicine) ||
    !isNumber(value.currentQuantity) ||
    !isNumber(value.proposedQuantity) ||
    !isString(value.reason) ||
    !isString(value.notes) ||
    !isString(value.requestedBy) ||
    !isString(value.createdAt) ||
    !['Pending', 'Approved', 'Rejected'].includes(String(value.status))
  ) throw new Error('The server returned an invalid stock adjustment request.')

  return {
    id: value.id,
    branchId: value.branchId,
    branch: value.branch,
    batchId: value.batchId,
    batchNumber: value.batchNumber,
    medicine: value.medicine,
    currentQuantity: value.currentQuantity,
    proposedQuantity: value.proposedQuantity,
    reason: value.reason,
    notes: value.notes,
    requestedBy: value.requestedBy,
    createdAt: value.createdAt,
    status: value.status as StockAdjustmentRequest['status'],
    ...('reviewedBy' in value && isString(value.reviewedBy) ? { reviewedBy: value.reviewedBy } : {}),
    ...('reviewedAt' in value && isString(value.reviewedAt) ? { reviewedAt: value.reviewedAt } : {}),
  }
}

function parseReport(value: unknown): PharmacyInventoryReport {
  if (
    !isApiRecord(value) ||
    !isString(value.id) ||
    !isString(value.branchId) ||
    !isString(value.branch) ||
    !isString(value.medicine) ||
    !isString(value.batchId) ||
    !isString(value.batchNumber) ||
    (value.kind !== 'Damaged' && value.kind !== 'Expired') ||
    !isNumber(value.quantity) ||
    !isString(value.notes) ||
    !isString(value.reportedBy) ||
    !isString(value.createdAt) ||
    (value.status !== 'Reported' && value.status !== 'Reviewed')
  ) throw new Error('The server returned an invalid inventory issue report.')

  return {
    id: value.id,
    branchId: value.branchId,
    branch: value.branch,
    medicine: value.medicine,
    batchId: value.batchId,
    batchNumber: value.batchNumber,
    kind: value.kind,
    quantity: value.quantity,
    notes: value.notes,
    reportedBy: value.reportedBy,
    createdAt: value.createdAt,
    status: value.status,
  }
}

function parseRestockRequest(value: unknown): RestockRequest {
  if (
    !isApiRecord(value) ||
    !isString(value.id) ||
    !isString(value.branchId) ||
    !isString(value.branch) ||
    !isString(value.medicine) ||
    !isNumber(value.quantity) ||
    !isString(value.notes) ||
    !isString(value.requestedBy) ||
    !isString(value.createdAt) ||
    !['Pending', 'Purchase submitted', 'Received'].includes(String(value.status))
  ) throw new Error('The server returned an invalid restock request.')

  return {
    id: value.id,
    branchId: value.branchId,
    branch: value.branch,
    medicine: value.medicine,
    quantity: value.quantity,
    notes: value.notes,
    requestedBy: value.requestedBy,
    createdAt: value.createdAt,
    status: value.status as RestockRequest['status'],
  }
}

function parseArray<T>(value: unknown, parser: (item: unknown) => T, label: string): T[] {
  if (!Array.isArray(value)) throw new Error(`The server returned an invalid ${label} list.`)
  return value.map(parser)
}

export async function getInventorySnapshot(): Promise<InventorySnapshot> {
  const payload = await apiRequest('/inventory')
  if (!isApiRecord(payload)) throw new Error('The server returned an invalid inventory response.')
  return {
    batches: parseArray(payload.batches, parseBatch, 'batch'),
    movements: parseArray(payload.movements, parseMovement, 'stock movement'),
    adjustments: parseArray(payload.adjustments, parseAdjustment, 'adjustment request'),
    reports: parseArray(payload.reports, parseReport, 'issue report'),
    restockRequests: parseArray(payload.restockRequests, parseRestockRequest, 'restock request'),
  }
}

export interface InventoryReceiptInput {
  branchId: string
  supplier: string
  transactionDate: string
  notes: string
  reference?: string
  lines: Array<{ medicine: string; batchNumber: string; manufacturingDate: string; expiryDate: string; quantity: number }>
}

export interface InventoryBatchInput {
  branchId: string
  medicine: string
  batchNumber: string
  manufacturingDate: string
  expiryDate: string
  quantity: number
}

export function createInventoryBatch(input: InventoryBatchInput) {
  return apiRequest('/inventory/batches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateInventoryBatch(id: string, input: InventoryBatchInput) {
  return apiRequest(`/inventory/batches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function deleteInventoryBatch(id: string) {
  return apiRequest(`/inventory/batches/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function saveInventoryReceipt(input: InventoryReceiptInput) {
  return apiRequest('/inventory/receipts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export interface InventoryAdjustmentInput {
  branchId: string
  direction: 'Increase' | 'Decrease'
  notes: string
  lines: Array<{ batchId: string; quantity: number; reason: string }>
}

export function saveInventoryAdjustment(input: InventoryAdjustmentInput) {
  return apiRequest('/inventory/adjustments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function reviewInventoryAdjustment(id: string, status: 'Approved' | 'Rejected') {
  return apiRequest(`/inventory/adjustments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}

export function markBatchExpiryReviewed(id: string, reviewed: boolean) {
  return apiRequest(`/inventory/batches/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewed }),
  })
}

export function submitInventoryIssueReport(input: {
  branchId: string
  batchId: string
  kind: 'Damaged' | 'Expired'
  quantity: number
  notes: string
}) {
  return apiRequest('/inventory/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function reviewInventoryIssueReport(id: string) {
  return apiRequest(`/inventory/reports/${encodeURIComponent(id)}/review`, { method: 'PATCH' })
}

export function submitInventoryRestockRequest(input: {
  branchId: string
  medicine: string
  quantity: number
  notes: string
}) {
  return apiRequest('/inventory/restock-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateInventoryRestockRequest(id: string, status: 'Purchase submitted' | 'Received') {
  return apiRequest(`/inventory/restock-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}
