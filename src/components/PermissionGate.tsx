import type { ReactNode } from 'react'
import { hasPermission, type Permission } from '../config/permissions.ts'
import { useAuth } from '../context/AuthContext.tsx'

interface PermissionGateProps {
  permission: Permission
  children: ReactNode
  fallback?: ReactNode
}

export function PermissionGate({ permission, children, fallback = null }: PermissionGateProps) {
  const { user } = useAuth()
  return user && hasPermission(user.role, permission) ? children : fallback
}
