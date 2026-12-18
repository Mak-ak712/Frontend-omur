import { apiRequest, isApiRecord } from './client.ts'

export interface OrganizationSettings {
  name: string
  currency: 'ETB'
  timezone: 'East Africa Time' | 'Central Africa Time' | 'UTC'
  language: 'English' | 'Amharic' | 'Swahili'
}

function parseSettings(value: unknown): OrganizationSettings {
  if (
    !isApiRecord(value) ||
    typeof value.name !== 'string' ||
    value.currency !== 'ETB' ||
    (value.timezone !== 'East Africa Time' && value.timezone !== 'Central Africa Time' && value.timezone !== 'UTC') ||
    (value.language !== 'English' && value.language !== 'Amharic' && value.language !== 'Swahili')
  ) throw new Error('The server returned invalid organization settings.')
  return {
    name: value.name,
    currency: value.currency,
    timezone: value.timezone,
    language: value.language,
  }
}

export async function getOrganizationSettings(): Promise<OrganizationSettings> {
  const payload = await apiRequest('/settings/organization')
  if (!isApiRecord(payload)) throw new Error('The server returned invalid organization settings.')
  return parseSettings(payload.settings)
}

export async function saveOrganizationSettings(settings: OrganizationSettings): Promise<OrganizationSettings> {
  const payload = await apiRequest('/settings/organization', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  })
  if (!isApiRecord(payload)) throw new Error('The server returned invalid organization settings.')
  return parseSettings(payload.settings)
}
