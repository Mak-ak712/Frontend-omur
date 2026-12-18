import { apiRequest, isApiRecord } from './client.ts'

export interface ApiMedicineCategory {
  id: string
  name: string
  description: string
}

export interface ApiCatalogMedicine {
  id: string
  name: string
  category: string
  price: number
  reorderAt: number
  dosageInstructions: string
  usageInstructions: string
  imageUrl: string | null
}

export interface CatalogSnapshot {
  categories: ApiMedicineCategory[]
  medicines: ApiCatalogMedicine[]
}

export async function getCatalogSnapshot(): Promise<CatalogSnapshot> {
  const payload = await apiRequest('/catalog')
  if (!isApiRecord(payload) || !Array.isArray(payload.categories) || !Array.isArray(payload.medicines)) {
    throw new Error('The server returned an invalid medicine catalog.')
  }
  return {
    categories: payload.categories as ApiMedicineCategory[],
    medicines: payload.medicines as ApiCatalogMedicine[],
  }
}

export function createMedicineCategory(input: { name: string; description: string }) {
  return apiRequest('/catalog/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateMedicineCategory(originalName: string, input: { name: string; description: string }) {
  return apiRequest(`/catalog/categories/${encodeURIComponent(originalName)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function deleteMedicineCategory(name: string) {
  return apiRequest(`/catalog/categories/${encodeURIComponent(name)}`, { method: 'DELETE' })
}

export function createCatalogMedicine(input: {
  name: string
  category: string
  price: number
  reorderAt: number
  dosageInstructions?: string
  usageInstructions?: string
  imageUrl?: string | null
}) {
  return apiRequest('/catalog/medicines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateCatalogMedicine(id: string, input: {
  name: string
  category: string
  price: number
  reorderAt: number
  dosageInstructions?: string
  usageInstructions?: string
  imageUrl?: string | null
}) {
  return apiRequest(`/catalog/medicines/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export async function uploadMedicineImage(input: { mimeType: string; data: string }): Promise<string> {
  const payload = await apiRequest('/catalog/medicine-images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!isApiRecord(payload) || typeof payload.imageUrl !== 'string') {
    throw new Error('The server returned an invalid medicine image URL.')
  }
  return payload.imageUrl
}

export function deleteCatalogMedicine(id: string) {
  return apiRequest(`/catalog/medicines/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
