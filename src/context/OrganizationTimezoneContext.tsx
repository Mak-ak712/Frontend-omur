import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getOrganizationSettings, type OrganizationSettings } from '../api/settings.ts'
import { useAuth } from './AuthContext.tsx'

const timezoneIds: Record<OrganizationSettings['timezone'], string> = {
  'East Africa Time': 'Africa/Addis_Ababa',
  'Central Africa Time': 'Africa/Maputo',
  UTC: 'UTC',
}

interface TimezoneContextValue {
  timeZone: string
  timeZoneError: string
  updateTimeZone: (timeZone: OrganizationSettings['timezone']) => void
}

interface TimezoneState {
  userId: string
  timeZone: string
  error: string
}

const OrganizationTimezoneContext = createContext<TimezoneContextValue | null>(null)

function organizationTimeZoneId(timezone: OrganizationSettings['timezone']): string {
  return timezoneIds[timezone]
}

export function OrganizationTimezoneProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [state, setState] = useState<TimezoneState | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    getOrganizationSettings()
      .then((settings) => {
        if (active) {
          setState({
            userId,
            timeZone: organizationTimeZoneId(settings.timezone),
            error: '',
          })
        }
      })
      .catch((error: unknown) => {
        console.error('Could not load the organization timezone.', error)
        if (active) {
          setState({
            userId,
            timeZone: timezoneIds['East Africa Time'],
            error: error instanceof Error ? error.message : 'Could not load the organization timezone.',
          })
        }
      })
    return () => { active = false }
  }, [userId])

  const value = useMemo<TimezoneContextValue>(() => {
    const current = user && state?.userId === user.id ? state : null
    return {
      timeZone: user ? current?.timeZone ?? timezoneIds['East Africa Time'] : timezoneIds['East Africa Time'],
      timeZoneError: current?.error ?? '',
      updateTimeZone: (timezone) => {
        if (!user) return
        setState({
          userId: user.id,
          timeZone: organizationTimeZoneId(timezone),
          error: '',
        })
      },
    }
  }, [state, user])

  return <OrganizationTimezoneContext.Provider value={value}>{children}</OrganizationTimezoneContext.Provider>
}

export function useOrganizationTimezone(): TimezoneContextValue {
  const context = useContext(OrganizationTimezoneContext)
  if (!context) throw new Error('useOrganizationTimezone must be used within OrganizationTimezoneProvider.')
  return context
}
