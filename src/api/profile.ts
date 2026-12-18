import { apiRequest, isApiRecord } from './client.ts'
import type { AuthUser } from '../context/AuthContext.tsx'

export interface ApiProfile extends AuthUser {
  phone: string
}

function parseProfile(value: unknown): ApiProfile {
  if (
    !isApiRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.email !== 'string' ||
    typeof value.phone !== 'string' ||
    (value.role !== 'OWNER' && value.role !== 'MANAGER' && value.role !== 'PHARMACIST' && value.role !== 'INVENTORY_STAFF') ||
    (value.branchId !== null && typeof value.branchId !== 'string') ||
    (value.branchName !== null && typeof value.branchName !== 'string')
  ) throw new Error('The server returned invalid profile data.')

  return {
    id: value.id,
    name: value.name,
    email: value.email,
    phone: value.phone,
    role: value.role,
    branchId: value.branchId,
    branchName: value.branchName,
  }
}

export async function getMyProfile(): Promise<ApiProfile> {
  const payload = await apiRequest('/auth/profile')
  if (!isApiRecord(payload)) throw new Error('The server returned invalid profile data.')
  return parseProfile(payload.profile)
}

export async function updateMyProfile(input: { name: string; email: string; phone: string }): Promise<ApiProfile> {
  const payload = await apiRequest('/auth/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!isApiRecord(payload)) throw new Error('The server returned invalid profile data.')
  return parseProfile(payload.profile)
}
