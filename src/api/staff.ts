import { apiRequest, isApiRecord } from './client.ts'

export type StaffRole = 'OWNER' | 'MANAGER' | 'PHARMACIST' | 'INVENTORY_STAFF'
export type AssignableStaffRole = Exclude<StaffRole, 'OWNER'>
export type StaffStatus = 'ACTIVE' | 'INACTIVE'

export interface StaffUser {
  id: string
  name: string
  email: string
  role: StaffRole
  branchId: string | null
  branchName: string | null
  status: StaffStatus
}

export interface StaffUserInput {
  name: string
  email: string
  role: AssignableStaffRole
  branchId: string | null
  status: StaffStatus
}

function parseStaffUser(value: unknown): StaffUser {
  if (
    !isApiRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.email !== 'string' ||
    (value.role !== 'OWNER' && value.role !== 'MANAGER' && value.role !== 'PHARMACIST' && value.role !== 'INVENTORY_STAFF') ||
    (value.branchId !== null && typeof value.branchId !== 'string') ||
    (value.branchName !== null && typeof value.branchName !== 'string') ||
    (value.status !== 'ACTIVE' && value.status !== 'INACTIVE')
  ) throw new Error('The server returned an invalid staff record.')

  return {
    id: value.id,
    name: value.name,
    email: value.email,
    role: value.role,
    branchId: value.branchId,
    branchName: value.branchName,
    status: value.status,
  }
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  const payload = await apiRequest('/users')
  if (!isApiRecord(payload) || !Array.isArray(payload.users)) {
    throw new Error('The server returned an invalid staff list.')
  }
  return payload.users.map(parseStaffUser)
}

export async function createStaffUser(
  user: StaffUserInput & { password: string },
): Promise<StaffUser> {
  const payload = await apiRequest('/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  })
  if (!isApiRecord(payload)) throw new Error('The server returned an invalid staff response.')
  return parseStaffUser(payload.user)
}

export async function updateStaffUser(id: string, user: StaffUserInput): Promise<StaffUser> {
  const payload = await apiRequest(`/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  })
  if (!isApiRecord(payload)) throw new Error('The server returned an invalid staff response.')
  return parseStaffUser(payload.user)
}
