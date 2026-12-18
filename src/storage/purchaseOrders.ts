export interface PurchaseLine {
  id: number
  medicine: string
  quantity: number
  unitCost: number
  receivedQuantity?: number
}

export type PurchaseStatus = 'Awaiting approval' | 'Pending' | 'Completed' | 'Cancelled'

export interface PurchaseRecord {
  id: number
  reference: string
  branchId?: string
  branch?: string
  purchaseDate: string
  expectedDate: string
  supplier: string
  status: PurchaseStatus
  items: PurchaseLine[]
  notes: string
}

const STORAGE_KEY = 'omur.purchase-orders.v1'
const UPDATE_EVENT = 'omur:purchase-orders-updated'

const dateFromToday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const initialPurchases: PurchaseRecord[] = [
  { id: 1, reference: 'PO-2026-041', branchId: 'main', purchaseDate: dateFromToday(-7), expectedDate: dateFromToday(-2), supplier: 'Pharma Co.', status: 'Completed', items: [{ id: 1, medicine: 'Paracetamol 500mg Tablets', quantity: 500, unitCost: 2.5 }, { id: 2, medicine: 'Amoxicillin 250mg Capsules', quantity: 250, unitCost: 5 }], notes: 'Monthly stock replenishment' },
  { id: 2, reference: 'PO-2026-040', branchId: 'north', purchaseDate: dateFromToday(-14), expectedDate: dateFromToday(-8), supplier: 'MedSupply PLC', status: 'Completed', items: [{ id: 1, medicine: 'Amoxicillin 250mg Capsules', quantity: 300, unitCost: 4 }, { id: 2, medicine: 'Vitamin C 1000mg', quantity: 200, unitCost: 3 }], notes: '' },
  { id: 3, reference: 'PO-2026-039', branchId: 'main', purchaseDate: dateFromToday(-3), expectedDate: dateFromToday(4), supplier: 'HealthPlus Ltd.', status: 'Pending', items: [{ id: 1, medicine: 'Cough Relief Syrup 100ml', quantity: 300, unitCost: 4 }], notes: 'Deliver to Main Branch' },
]

function isPurchaseRecord(value: unknown): value is PurchaseRecord {
  if (typeof value !== 'object' || value === null) return false
  const purchase = value as Partial<PurchaseRecord>
  return typeof purchase.id === 'number' &&
    typeof purchase.reference === 'string' &&
    typeof purchase.purchaseDate === 'string' &&
    typeof purchase.expectedDate === 'string' &&
    typeof purchase.supplier === 'string' &&
    ['Awaiting approval', 'Pending', 'Completed', 'Cancelled'].includes(String(purchase.status)) &&
    Array.isArray(purchase.items) &&
    typeof purchase.notes === 'string'
}

export function getPurchaseOrders(): PurchaseRecord[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return initialPurchases
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isPurchaseRecord)) return parsed
  } catch (error) {
    console.warn('Could not read saved purchase orders.', error)
  }
  console.warn('Saved purchase orders have an unexpected format; using demo records.')
  return initialPurchases
}

export function savePurchaseOrders(purchases: PurchaseRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(purchases))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToPurchaseOrders(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
