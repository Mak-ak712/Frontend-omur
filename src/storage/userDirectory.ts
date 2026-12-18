export interface UserRecord {
  id: number
  name: string
  email: string
  role: 'Administrator' | 'Manager' | 'Pharmacist' | 'Inventory Staff'
  branch: string
  status: 'Active' | 'Inactive'
}

const STORAGE_KEY = 'omur.user-directory.v1'
const UPDATE_EVENT = 'omur:user-directory-updated'
const BRANCH_STAFF_SEED_KEY = 'omur.user-directory.branch-staff-seeded.v1'

const branchStaffDemoUsers: UserRecord[] = [
  { id: 6, name: 'Manager Main Preview', email: 'manager-main-preview@local.test', role: 'Manager', branch: 'Main Branch', status: 'Active' },
  { id: 7, name: 'Manager South Preview', email: 'manager-south-preview@local.test', role: 'Manager', branch: 'Branch South', status: 'Active' },
  { id: 8, name: 'Pharmacist North Preview', email: 'pharmacist-north-preview@local.test', role: 'Pharmacist', branch: 'Branch North', status: 'Active' },
  { id: 9, name: 'Pharmacist South Preview', email: 'pharmacist-south-preview@local.test', role: 'Pharmacist', branch: 'Branch South', status: 'Active' },
]

const initialUsers: UserRecord[] = [
  { id: 1, name: 'Sara Mamo', email: 'sara@medipro.com', role: 'Administrator', branch: 'Main Branch', status: 'Active' },
  { id: 2, name: 'Liway Getachew', email: 'liway@medipro.com', role: 'Manager', branch: 'Branch North', status: 'Active' },
  { id: 3, name: 'Mekonen Tesfaye', email: 'mekonen@medipro.com', role: 'Pharmacist', branch: 'Main Branch', status: 'Active' },
  { id: 4, name: 'Inventory Staff Preview', email: 'inventory-preview@local.test', role: 'Inventory Staff', branch: 'All branches', status: 'Active' },
  { id: 5, name: 'Pharmacist POS Preview', email: 'cashier-preview@local.test', role: 'Pharmacist', branch: 'Main Branch', status: 'Active' },
  ...branchStaffDemoUsers,
]

function seedBranchStaff(users: UserRecord[]): UserRecord[] {
  if (localStorage.getItem(BRANCH_STAFF_SEED_KEY)) return users

  const existingEmails = new Set(users.map((user) => user.email.toLowerCase()))
  const missingUsers = branchStaffDemoUsers.filter((user) => !existingEmails.has(user.email.toLowerCase()))
  const nextId = Math.max(0, ...users.map((user) => user.id)) + 1
  const seededUsers = [
    ...users,
    ...missingUsers.map((user, index) => ({ ...user, id: nextId + index })),
  ]

  localStorage.setItem(STORAGE_KEY, JSON.stringify(seededUsers))
  localStorage.setItem(BRANCH_STAFF_SEED_KEY, '1')
  return seededUsers
}

function normalizeUserRecord(value: unknown): UserRecord | null {
  if (typeof value !== 'object' || value === null) return null
  const user = value as Record<string, unknown>
  const role = user.role === 'Cashier' ? 'Pharmacist' : user.role
  if (
    typeof user.id !== 'number' ||
    typeof user.name !== 'string' ||
    typeof user.email !== 'string' ||
    (role !== 'Administrator' && role !== 'Manager' && role !== 'Pharmacist' && role !== 'Inventory Staff') ||
    typeof user.branch !== 'string' ||
    (user.status !== 'Active' && user.status !== 'Inactive')
  ) return null
  return { id: user.id, name: user.name, email: user.email, role, branch: user.branch, status: user.status }
}

export function getUserDirectory(): UserRecord[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return seedBranchStaff(initialUsers)
  let parsed: unknown
  try {
    parsed = JSON.parse(stored)
  } catch (error) {
    console.warn('Could not read the saved user directory.', error)
    return initialUsers
  }
  if (Array.isArray(parsed)) {
    const users = parsed.map(normalizeUserRecord)
    if (users.every((user) => user !== null)) {
      const normalizedUsers = users.filter((user): user is UserRecord => user !== null)
      const hasLegacyCashierRole = parsed.some((item) =>
        typeof item === 'object' && item !== null && 'role' in item && item.role === 'Cashier',
      )
      if (hasLegacyCashierRole) localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedUsers))
      return seedBranchStaff(normalizedUsers)
    }
  }
  console.warn('The saved user directory has an unexpected format; using demo records.')
  return initialUsers
}

export function saveUserDirectory(users: UserRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(users))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToUserDirectory(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
