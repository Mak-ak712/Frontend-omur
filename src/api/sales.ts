import { apiRequest, isApiRecord } from './client.ts'

export interface ApiCustomer {
  id: string
  branchId: string
  name: string
  phone: string
  createdAt: string
}

export interface ApiSaleLine {
  name: string
  quantity: number
  price: number
}

export interface ApiSale {
  reference: string
  date: string
  customer: string
  branchId: string
  payment: string
  lines: ApiSaleLine[]
  subtotal: number
  discount: number
  total: number
  status: 'Completed' | 'Refunded'
}

export async function listCustomers(): Promise<ApiCustomer[]> {
  const payload = await apiRequest('/sales/customers')
  if (!isApiRecord(payload) || !Array.isArray(payload.customers)) {
    throw new Error('The server returned an invalid customer list.')
  }
  return payload.customers as ApiCustomer[]
}

export function createCustomer(input: { branchId: string; name: string; phone: string }) {
  return apiRequest('/sales/customers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export async function listSales(): Promise<ApiSale[]> {
  const payload = await apiRequest('/sales')
  if (!isApiRecord(payload) || !Array.isArray(payload.sales)) {
    throw new Error('The server returned an invalid sales list.')
  }
  return payload.sales as ApiSale[]
}

export function createSale(input: {
  branchId: string
  customer: string
  payment: 'Cash' | 'Mobile money'
  discount: number
  lines: ApiSaleLine[]
  handoffId?: string
}) {
  return apiRequest('/sales', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function refundSale(reference: string) {
  return apiRequest(`/sales/${encodeURIComponent(reference)}/refund`, { method: 'PATCH' })
}

export async function getPharmacistDiscountLimitApi(): Promise<number> {
  const payload = await apiRequest('/sales/discount-limit')
  if (!isApiRecord(payload) || typeof payload.percent !== 'number') {
    throw new Error('The server returned an invalid discount limit.')
  }
  return payload.percent
}

export function savePharmacistDiscountLimitApi(percent: number) {
  return apiRequest('/sales/discount-limit', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ percent }),
  })
}
