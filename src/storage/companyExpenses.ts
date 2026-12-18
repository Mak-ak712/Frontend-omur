export type ExpenseStatus = 'Awaiting approval' | 'Pending' | 'Paid' | 'Rejected'

export interface ExpenseRecord {
  id: number
  title: string
  category: string
  branch: string
  branchId?: string
  date: string
  amount: number
  status: ExpenseStatus
}

const STORAGE_KEY = 'omur.company-expenses.v1'
const UPDATE_EVENT = 'omur:company-expenses-updated'

const dateFromToday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const initialExpenses: ExpenseRecord[] = [
  { id: 1, title: 'Electricity bill', category: 'Utilities', branch: 'Main Branch', branchId: 'main', date: dateFromToday(-3), amount: 450, status: 'Paid' },
  { id: 2, title: 'Branch maintenance', category: 'Maintenance', branch: 'Branch North', branchId: 'north', date: dateFromToday(-5), amount: 320, status: 'Paid' },
  { id: 3, title: 'Staff training', category: 'Training', branch: 'Main Branch', branchId: 'main', date: dateFromToday(-2), amount: 180, status: 'Pending' },
  { id: 4, title: 'Internet subscription', category: 'Utilities', branch: 'Branch South', branchId: 'south', date: dateFromToday(-1), amount: 120, status: 'Pending' },
]

function isExpenseRecord(value: unknown): value is ExpenseRecord {
  if (typeof value !== 'object' || value === null) return false
  const expense = value as Partial<ExpenseRecord>
  return typeof expense.id === 'number' &&
    typeof expense.title === 'string' &&
    typeof expense.category === 'string' &&
    typeof expense.branch === 'string' &&
    typeof expense.date === 'string' &&
    typeof expense.amount === 'number' &&
    ['Awaiting approval', 'Pending', 'Paid', 'Rejected'].includes(String(expense.status))
}

export function getCompanyExpenses(): ExpenseRecord[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return initialExpenses
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isExpenseRecord)) return parsed
  } catch (error) {
    console.warn('Could not read saved company expenses.', error)
  }
  console.warn('Saved company expenses have an unexpected format; using demo records.')
  return initialExpenses
}

export function saveCompanyExpenses(expenses: ExpenseRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToCompanyExpenses(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
