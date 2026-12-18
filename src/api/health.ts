import { API_BASE_URL } from '../config/api.ts'
import { isApiRecord } from './client.ts'

export async function getSystemHealth(signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    credentials: 'include',
    signal,
  })
  if (!response.ok) return false

  const payload: unknown = await response.json()
  return isApiRecord(payload) &&
    payload.status === 'ok' &&
    payload.database === 'connected'
}
