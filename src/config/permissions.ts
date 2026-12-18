export type Role = 'OWNER' | 'MANAGER' | 'PHARMACIST' | 'INVENTORY_STAFF'

export type Permission =
  | 'dashboard:view'
  | 'branches:manage'
  | 'branches:request'
  | 'roles:manage'
  | 'users:manage'
  | 'medicines:view'
  | 'medicines:request'
  | 'medicines:manage'
  | 'medicines:clinical-info:manage'
  | 'prescriptions:view'
  | 'prescriptions:manage'
  | 'customers:view'
  | 'customers:manage'
  | 'inventory:view'
  | 'inventory:manage'
  | 'inventory:approve'
  | 'procurement:view'
  | 'procurement:receive'
  | 'procurement:manage'
  | 'procurement:approve'
  | 'suppliers:view'
  | 'suppliers:manage'
  | 'sales:view'
  | 'sales:manage'
  | 'sales:history'
  | 'sales:discounts'
  | 'sales:discounts:apply'
  | 'sales:refunds:request'
  | 'transfers:view'
  | 'transfers:create'
  | 'transfers:approve'
  | 'transfers:fulfill'
  | 'expenses:view'
  | 'expenses:manage'
  | 'expenses:approve'
  | 'reports:sales'
  | 'reports:inventory'
  | 'reports:branch'
  | 'reports:financial'
  | 'settings:manage'
  | 'profile:view'
  | 'password:change'
  | 'notifications:view'

export const rolePermissions: Record<Role, readonly Permission[]> = {
  OWNER: [
    'dashboard:view', 'branches:manage', 'roles:manage', 'users:manage',
    'medicines:view', 'medicines:manage', 'inventory:view', 'inventory:manage', 'inventory:approve',
    'procurement:view', 'procurement:receive', 'procurement:manage', 'procurement:approve',
    'suppliers:view', 'suppliers:manage', 'sales:view', 'sales:manage', 'sales:history', 'sales:discounts',
    'transfers:view', 'transfers:create', 'transfers:approve', 'transfers:fulfill',
    'expenses:view', 'expenses:manage', 'expenses:approve',
    'reports:sales', 'reports:inventory', 'reports:branch', 'reports:financial',
    'settings:manage', 'profile:view', 'password:change', 'notifications:view',
  ],
  MANAGER: [
    'dashboard:view', 'users:manage', 'medicines:request',
    'medicines:view', 'inventory:view', 'procurement:view', 'procurement:receive',
    'procurement:manage', 'suppliers:view', 'sales:view', 'sales:manage', 'sales:history', 'sales:discounts',
    'transfers:view', 'transfers:create', 'transfers:fulfill',
    'expenses:manage', 'reports:sales', 'reports:inventory', 'reports:branch',
    'expenses:view', 'reports:financial', 'profile:view', 'password:change', 'notifications:view',
  ],
  PHARMACIST: [
    'dashboard:view', 'medicines:view', 'medicines:clinical-info:manage', 'prescriptions:view', 'prescriptions:manage',
    'customers:view', 'customers:manage', 'inventory:view',
    'sales:view', 'sales:manage', 'sales:history', 'sales:discounts:apply', 'sales:refunds:request',
    'reports:inventory', 'profile:view', 'password:change', 'notifications:view',
  ],
  INVENTORY_STAFF: [
    'dashboard:view', 'medicines:view', 'inventory:view', 'inventory:manage',
    'procurement:view', 'procurement:receive', 'suppliers:view',
    'transfers:view', 'transfers:create', 'transfers:fulfill', 'reports:inventory', 'profile:view',
    'password:change', 'notifications:view',
  ],
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return rolePermissions[role].includes(permission)
}
