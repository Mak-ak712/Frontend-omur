import { apiRequest, isApiRecord } from './client.ts'

export interface ApiBranch {
  id: string
  name: string
  location: string
  active: boolean
}

export async function listApiBranches(): Promise<ApiBranch[]> {
  const payload = await apiRequest('/branches')
  if (!isApiRecord(payload) || !Array.isArray(payload.branches)) {
    throw new Error('The server returned an invalid branch list.')
  }

  return payload.branches.map((value) => {
    if (
      !isApiRecord(value) ||
      typeof value.id !== 'string' ||
      typeof value.name !== 'string' ||
      typeof value.location !== 'string' ||
      typeof value.active !== 'boolean'
    ) throw new Error('The server returned an invalid branch record.')

    return {
      id: value.id,
      name: value.name,
      location: value.location,
      active: value.active,
    }
  })
}

export function createApiBranch(input: { name: string; location: string; active: boolean }) {
  return apiRequest('/branches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updateApiBranch(id: string, input: { name: string; location: string; active: boolean }) {
  return apiRequest(`/branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function deleteApiBranch(id: string) {
  return apiRequest(`/branches/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
