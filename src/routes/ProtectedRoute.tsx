import type { ReactNode } from 'react'
import type { Permission } from '../config/permissions.ts'
import { useAuth } from '../context/AuthContext.tsx'
import AccessDenied from '../pages/system/AccessDenied.tsx'
import { PermissionGate } from '../components/PermissionGate.tsx'

interface ProtectedRouteProps {
  permission: Permission
  children: ReactNode
  onGoDashboard: () => void
}

export function ProtectedRoute({ permission, children, onGoDashboard }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <main>Checking sign-in...</main>
  if (!user) return <AccessDenied onGoBack={onGoDashboard} onGoDashboard={onGoDashboard} />
  return (
    <PermissionGate permission={permission} fallback={<AccessDenied onGoBack={onGoDashboard} onGoDashboard={onGoDashboard} />}>
      {children}
    </PermissionGate>
  )
}
