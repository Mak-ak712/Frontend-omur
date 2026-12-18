import { apiRequest, isApiRecord } from './client.ts'

export async function changePassword(input: { currentPassword: string; newPassword: string }): Promise<void> {
  await apiRequest('/auth/password', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export async function requestPasswordReset(email: string): Promise<string> {
  const payload = await apiRequest('/auth/password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  if (!isApiRecord(payload) || typeof payload.message !== 'string') {
    throw new Error('The server returned an invalid password-reset response.')
  }
  return payload.message
}

export async function confirmPasswordReset(input: { token: string; password: string }): Promise<string> {
  const payload = await apiRequest('/auth/password-reset/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!isApiRecord(payload) || typeof payload.message !== 'string') {
    throw new Error('The server returned an invalid password-reset response.')
  }
  return payload.message
}

export async function revokeOtherSessions(): Promise<number> {
  const payload = await apiRequest('/auth/sessions/revoke-others', { method: 'POST' })
  if (!isApiRecord(payload) || typeof payload.revoked !== 'number') {
    throw new Error('The server returned an invalid session response.')
  }
  return payload.revoked
}
