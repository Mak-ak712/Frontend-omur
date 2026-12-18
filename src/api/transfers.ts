import { apiRequest, isApiRecord } from './client.ts'

export interface ApiStockTransfer {
  id: string
  reference: string
  medicine: string
  from: string
  to: string
  quantity: number
  date: string
  status: 'Pending' | 'Approved' | 'Completed' | 'Rejected'
  notes: string
  fromBranchId?: string
  toBranchId?: string
}

export async function listStockTransfers(): Promise<ApiStockTransfer[]> {
  const payload = await apiRequest('/transfers')
  if (!isApiRecord(payload) || !Array.isArray(payload.transfers)) {
    throw new Error('The server returned an invalid stock transfer list.')
  }
  return payload.transfers as ApiStockTransfer[]
}

export function createStockTransfer(input: {
  fromBranchId: string
  toBranchId: string
  medicine: string
  quantity: number
  notes: string
}) {
  return apiRequest('/transfers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateStockTransferStatus(
  id: string,
  status: 'Approved' | 'Rejected' | 'Completed',
) {
  return apiRequest(`/transfers/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}
