import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../config/permissions.ts'
import { API_BASE_URL } from '../config/api.ts'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: Role
  branchId: string | null
  branchName: string | null
}

interface AuthContextValue {
  user: AuthUser | null
  isLoading: boolean
  serviceUnavailable: boolean
  updateUser: (user: AuthUser) => void
  signIn: (email: string, password: string, rememberMe: boolean) => Promise<AuthUser | null>
  signOut: () => Promise<void>
  branchName: string | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

function parseAuthUser(value: unknown): AuthUser | null {
  if (typeof value !== 'object' || value === null || !('user' in value)) return null
  const user = value.user
  if (typeof user !== 'object' || user === null) return null
  if (
    !('id' in user) || typeof user.id !== 'string' ||
    !('name' in user) || typeof user.name !== 'string' ||
    !('email' in user) || typeof user.email !== 'string' ||
    !('role' in user) ||
    (user.role !== 'OWNER' && user.role !== 'MANAGER' && user.role !== 'PHARMACIST' && user.role !== 'INVENTORY_STAFF') ||
    !('branchId' in user) ||
    (user.branchId !== null && typeof user.branchId !== 'string') ||
    !('branchName' in user) ||
    (user.branchName !== null && typeof user.branchName !== 'string')
  ) return null

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    branchName: user.branchName,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [serviceUnavailable, setServiceUnavailable] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function restoreSession() {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          credentials: 'include',
          signal: controller.signal,
        })
        if (response.status !== 401) {
          if (!response.ok) throw new Error(`Session check failed with HTTP ${response.status}.`)
          const restoredUser = parseAuthUser(await response.json())
          if (!restoredUser) throw new Error('The backend returned an invalid session response.')
          if (active) setUser(restoredUser)
        }
        if (active) setServiceUnavailable(false)
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('Could not restore the sign-in session.', error)
        if (active) setServiceUnavailable(true)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void restoreSession()
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isLoading,
    serviceUnavailable,
    updateUser: setUser,
    signIn: async (email, password, rememberMe) => {
      let response: Response
      try {
        response = await fetch(`${API_BASE_URL}/auth/login`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, rememberMe }),
        })
      } catch (error) {
        console.error('Could not reach the sign-in service.', error)
        setServiceUnavailable(true)
        throw new Error('Cannot connect to the sign-in service. Check that the backend is running.')
      }
      if (response.status === 401) {
        setServiceUnavailable(false)
        return null
      }
      if (!response.ok) {
        setServiceUnavailable(true)
        throw new Error(`Sign-in service returned HTTP ${response.status}.`)
      }

      const nextUser = parseAuthUser(await response.json())
      if (!nextUser) throw new Error('The backend returned an invalid sign-in response.')
      setUser(nextUser)
      setServiceUnavailable(false)
      return nextUser
    },
    signOut: async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/logout`, {
          method: 'POST',
          credentials: 'include',
        })
        if (!response.ok) throw new Error(`Sign-out service returned HTTP ${response.status}.`)
        setUser(null)
        setServiceUnavailable(false)
      } catch (error) {
        console.error('Could not end the sign-in session.', error)
        setServiceUnavailable(true)
        throw new Error('Could not sign out because the backend is unavailable.')
      }
    },
    branchName: user?.branchName ?? null,
  }), [user, isLoading, serviceUnavailable])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
