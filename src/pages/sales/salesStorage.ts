export interface SaleLine {
  name: string
  quantity: number
  price: number
}

export interface SaleRecord {
  reference: string
  date: string
  customer: string
  branchId?: string
  soldBy?: string
  payment: string
  lines: SaleLine[]
  subtotal: number
  discount: number
  total: number
  status: 'Completed' | 'Refunded'
}

const SALES_STORAGE_KEY = 'medipro.sales.v1'
const SALES_UPDATE_EVENT = 'medipro:sales-updated'

const dateFromToday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toLocaleString()
}

const demoSales: SaleRecord[] = [
  { reference: 'POS-2026-001', date: dateFromToday(-1), customer: 'Walk-in customer', branchId: 'main', payment: 'Cash', lines: [{ name: 'Paracetamol 500mg Tablets', quantity: 6, price: 1.5 }, { name: 'Vitamin C 1000mg', quantity: 2, price: 3 }], subtotal: 15, discount: 0, total: 15, status: 'Completed' },
  { reference: 'POS-2026-002', date: dateFromToday(-2), customer: 'Marta Bekele', branchId: 'north', payment: 'Mobile money', lines: [{ name: 'Amoxicillin 250mg Capsules', quantity: 10, price: 2 }, { name: 'Cough Relief Syrup 100ml', quantity: 2, price: 4.25 }], subtotal: 28.5, discount: 1.5, total: 27, status: 'Completed' },
  { reference: 'POS-2026-003', date: dateFromToday(-3), customer: 'Walk-in customer', branchId: 'main', payment: 'Card', lines: [{ name: 'Paracetamol 500mg Tablets', quantity: 4, price: 1.5 }], subtotal: 6, discount: 0, total: 6, status: 'Completed' },
]

export function getSales(): SaleRecord[] {
  try {
    const stored = localStorage.getItem(SALES_STORAGE_KEY)
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (Array.isArray(parsed)) return parsed as SaleRecord[]
    }
    localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(demoSales))
  } catch {
    return demoSales
  }
  return demoSales
}

export function saveSales(sales: SaleRecord[]) {
  try {
    localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(sales))
    window.dispatchEvent(new Event(SALES_UPDATE_EVENT))
  } catch {
    return
  }
}

export function recordSale(sale: SaleRecord) {
  saveSales([sale, ...getSales()])
}

export function markSaleRefunded(reference: string) {
  const sales = getSales()
  const sale = sales.find((item) => item.reference === reference && item.status === 'Completed')
  if (!sale) throw new Error('This sale is no longer available for an authorized refund.')
  const updatedSales = sales.map((item) => item.reference === reference ? { ...item, status: 'Refunded' as const } : item)
  localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(updatedSales))
  window.dispatchEvent(new Event(SALES_UPDATE_EVENT))
}

export function subscribeToSales(listener: () => void) {
  window.addEventListener(SALES_UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(SALES_UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
