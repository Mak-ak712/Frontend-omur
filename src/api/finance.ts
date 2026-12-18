import { apiRequest, isApiRecord } from './client.ts'

export interface ApiExpense {
  id: string
  title: string
  category: string
  branchId: string
  branch: string
  date: string
  amount: number
  status: 'Awaiting approval' | 'Pending' | 'Paid' | 'Rejected'
}

export async function listExpenses(): Promise<ApiExpense[]> {
  const payload = await apiRequest('/expenses')
  if (!isApiRecord(payload) || !Array.isArray(payload.expenses)) {
    throw new Error('The server returned an invalid expense list.')
  }
  return payload.expenses as ApiExpense[]
}

export function createExpense(input: {
  title: string
  category: string
  branchId: string
  date: string
  amount: number
}) {
  return apiRequest('/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateExpenseStatus(
  id: string,
  status: 'Pending' | 'Paid' | 'Rejected',
) {
  return apiRequest(`/expenses/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}

export function updateExpense(id: string, input: {
  title: string
  category: string
  branchId: string
  date: string
  amount: number
}) {
  return apiRequest(`/expenses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function deleteExpense(id: string) {
  return apiRequest(`/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function getReportSummary(period = 'Last 6 months', branchId?: string) {
  const params = new URLSearchParams({ period })
  if (branchId) params.set('branchId', branchId)
  const payload = await apiRequest(`/reports/summary?${params.toString()}`)
  if (!isApiRecord(payload)) {
    throw new Error('The server returned an invalid report summary.')
  }
  return payload
}
