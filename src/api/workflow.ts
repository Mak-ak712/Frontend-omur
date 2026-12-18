import { apiRequest, isApiRecord } from './client.ts'

export interface ApiApproval {
  id: string
  type: 'branch-create' | 'user-access' | 'medicine-create' | 'sale-refund'
  title: string
  description: string
  requester: string
  createdAt: string
  status: 'Pending' | 'Approved' | 'Rejected'
  payload: unknown
}

export async function listApprovals(): Promise<ApiApproval[]> {
  const payload = await apiRequest('/workflow/approvals')
  if (!isApiRecord(payload) || !Array.isArray(payload.approvals)) {
    throw new Error('The server returned an invalid approval list.')
  }
  return payload.approvals as ApiApproval[]
}

export function createApproval(input: {
  type: ApiApproval['type']
  title: string
  description: string
  payload: unknown
}) {
  return apiRequest('/workflow/approvals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function resolveApproval(id: string, status: 'Approved' | 'Rejected') {
  return apiRequest(`/workflow/approvals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}

export interface ApiNotification {
  id: string
  branchId: string | null
  title: string
  message: string
  category: 'Inventory' | 'Sales' | 'System' | 'Orders'
  unread: boolean
  createdAt: string
}

export async function listNotifications(): Promise<ApiNotification[]> {
  const payload = await apiRequest('/workflow/notifications')
  if (!isApiRecord(payload) || !Array.isArray(payload.notifications)) {
    throw new Error('The server returned an invalid notification list.')
  }
  return payload.notifications as ApiNotification[]
}

export function markNotificationRead(id: string) {
  return apiRequest(`/workflow/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
}

export function markAllNotificationsRead() {
  return apiRequest('/workflow/notifications/read-all', { method: 'PATCH' })
}

export function dismissNotification(id: string) {
  return apiRequest(`/workflow/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export interface ApiPreferences {
  lowStock: boolean
  expiryAlerts: boolean
  dailySummary: boolean
  compactTables: boolean
  theme: string
}

export async function getPreferences(): Promise<ApiPreferences> {
  const payload = await apiRequest('/workflow/preferences')
  if (!isApiRecord(payload) || !isApiRecord(payload.preferences)) {
    throw new Error('The server returned invalid preference data.')
  }
  return payload.preferences as unknown as ApiPreferences
}

export function savePreferences(preferences: ApiPreferences) {
  return apiRequest('/workflow/preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(preferences),
  })
}

export interface ApiAuditLog {
  id: string
  actor: string | null
  branchId: string | null
  branch: string | null
  action: string
  entityType: string
  entityId: string | null
  details: Record<string, unknown>
  createdAt: string
}

export async function listAuditLogs(limit = 100): Promise<ApiAuditLog[]> {
  const payload = await apiRequest(`/workflow/audit?limit=${encodeURIComponent(limit)}`)
  if (!isApiRecord(payload) || !Array.isArray(payload.logs)) {
    throw new Error('The server returned an invalid audit log list.')
  }
  return payload.logs as ApiAuditLog[]
}
