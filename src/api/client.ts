import { API_BASE_URL } from '../config/api.ts'

export function isApiRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function apiRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
  })

  if (response.status === 204) return null

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    if (response.ok) throw new Error('The server returned an invalid response.')
    payload = null
  }

  if (!response.ok) {
    const message = isApiRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Request failed with HTTP ${response.status}.`
    throw new Error(message)
  }

  return payload
}
