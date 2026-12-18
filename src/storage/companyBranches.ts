export interface CompanyBranch {
  id: string
  name: string
  location: string
  active: boolean
}

const INITIAL_BRANCHES: CompanyBranch[] = [
  { id: 'main', name: 'Main Branch', location: 'Addis Ababa', active: true },
  { id: 'north', name: 'Branch North', location: 'Bahir Dar', active: true },
  { id: 'south', name: 'Branch South', location: 'Hawassa', active: false },
]

const STORAGE_KEY = 'omur.company-branches.v1'
const UPDATE_EVENT = 'omur:company-branches-updated'

export function getCompanyBranches(): CompanyBranch[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return INITIAL_BRANCHES
  const parsed: unknown = JSON.parse(stored)
  return Array.isArray(parsed) ? parsed as CompanyBranch[] : INITIAL_BRANCHES
}

export function saveCompanyBranches(branches: CompanyBranch[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(branches))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToCompanyBranches(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
