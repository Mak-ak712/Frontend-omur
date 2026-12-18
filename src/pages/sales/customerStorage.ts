export interface CustomerRecord {
  id: string
  branchId: string
  name: string
  phone: string
  createdAt: string
}

const STORAGE_KEY = 'omur.customers.v1'
const UPDATE_EVENT = 'omur:customers-updated'

function isCustomer(value: unknown): value is CustomerRecord {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'branchId' in value && typeof value.branchId === 'string' &&
    'name' in value && typeof value.name === 'string' &&
    'phone' in value && typeof value.phone === 'string' &&
    'createdAt' in value && typeof value.createdAt === 'string'
}

export function getCustomers() {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return []
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isCustomer)) return parsed
    console.warn('Customer records have an unexpected shape; no stored customers were loaded.')
  } catch (error) {
    console.warn('Could not read customer records.', error)
  }
  return []
}

export function saveCustomer(customer: Omit<CustomerRecord, 'id' | 'createdAt'>) {
  const name = customer.name.trim()
  const phone = customer.phone.trim()
  if (!name || !phone) throw new Error('Enter both a customer name and phone number.')
  const customers = getCustomers()
  const duplicate = customers.find((item) =>
    item.branchId === customer.branchId &&
    (item.phone === phone || item.name.toLowerCase() === name.toLowerCase()),
  )
  if (duplicate) throw new Error('A customer with this name or phone number is already registered at this branch.')
  const record: CustomerRecord = {
    ...customer,
    name,
    phone,
    id: `CUS-${Date.now()}`,
    createdAt: new Date().toISOString(),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify([record, ...customers]))
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return record
}

export function subscribeToCustomers(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
