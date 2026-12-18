import { apiRequest, isApiRecord } from './client.ts'

export type RequestedStaffRole = 'MANAGER' | 'PHARMACIST' | 'INVENTORY_STAFF'

export interface AccessRequest {
  id: string
  name: string
  email: string
  requestedRole: RequestedStaffRole
  requestedBranch: string
  status: 'Pending'
  createdAt: string
}

function isRequestedStaffRole(value: unknown): value is RequestedStaffRole {
  return value === 'MANAGER' || value === 'PHARMACIST' || value === 'INVENTORY_STAFF'
}

export async function createAccessRequest(input: {
  name: string
  email: string
  requestedRole: RequestedStaffRole
  requestedBranch: string
}): Promise<void> {
  const payload = await apiRequest('/access-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!isApiRecord(payload) || typeof payload.id !== 'string' || payload.status !== 'Pending') {
    throw new Error('The server returned an invalid access request response.')
  }
}

export async function listAccessRequests(): Promise<AccessRequest[]> {
  const payload = await apiRequest('/access-requests')
  if (!isApiRecord(payload) || !Array.isArray(payload.requests)) {
    throw new Error('The server returned an invalid access request list.')
  }

  return payload.requests.map((value): AccessRequest => {
    if (
      !isApiRecord(value) ||
      typeof value.id !== 'string' ||
      typeof value.name !== 'string' ||
      typeof value.email !== 'string' ||
      !isRequestedStaffRole(value.requestedRole) ||
      typeof value.requestedBranch !== 'string' ||
      value.status !== 'Pending' ||
      typeof value.createdAt !== 'string'
    ) throw new Error('The server returned an invalid access request.')

    return {
      id: value.id,
      name: value.name,
      email: value.email,
      requestedRole: value.requestedRole,
      requestedBranch: value.requestedBranch,
      status: value.status,
      createdAt: value.createdAt,
    }
  })
}

export function reviewAccessRequest(id: string, status: 'Approved' | 'Rejected') {
  return apiRequest(`/access-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}
