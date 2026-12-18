import { apiRequest, isApiRecord } from './client.ts'

export interface ApiSupplier {
  id: string
  name: string
  contact: string
  email: string
  location: string
  status: 'Active' | 'Inactive'
}

export interface ApiPurchaseItem {
  id: string
  medicine: string
  quantity: number
  unitCost: number
  receivedQuantity: number
}

export interface ApiPurchase {
  id: string
  reference: string
  branchId: string
  branch?: string
  supplier: string
  purchaseDate: string
  expectedDate: string
  status: 'Awaiting approval' | 'Pending' | 'Completed' | 'Cancelled'
  items: ApiPurchaseItem[]
  notes: string
}

export async function listSuppliers(): Promise<ApiSupplier[]> {
  const payload = await apiRequest('/procurement/suppliers')
  if (!isApiRecord(payload) || !Array.isArray(payload.suppliers)) {
    throw new Error('The server returned an invalid supplier list.')
  }
  return payload.suppliers as ApiSupplier[]
}

export function createSupplier(input: Omit<ApiSupplier, 'id'>) {
  return apiRequest('/procurement/suppliers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateSupplier(id: string, input: Omit<ApiSupplier, 'id'>) {
  return apiRequest(`/procurement/suppliers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function deleteSupplier(id: string) {
  return apiRequest(`/procurement/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function listPurchases(): Promise<ApiPurchase[]> {
  const payload = await apiRequest('/procurement/purchases')
  if (!isApiRecord(payload) || !Array.isArray(payload.purchases)) {
    throw new Error('The server returned an invalid purchase list.')
  }
  return payload.purchases as ApiPurchase[]
}

export function createPurchase(input: {
  branchId: string
  supplier: string
  purchaseDate: string
  expectedDate: string
  notes: string
  items: Array<{ medicine: string; quantity: number; unitCost: number }>
}) {
  return apiRequest('/procurement/purchases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updatePurchaseStatus(id: string, status: 'Pending' | 'Cancelled') {
  return apiRequest(`/procurement/purchases/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}
