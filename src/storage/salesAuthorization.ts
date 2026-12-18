const DISCOUNT_LIMIT_KEY = 'omur.cashier-discount-limit.v1'
const UPDATE_EVENT = 'omur:sales-authorization-updated'

export function getPharmacistDiscountLimit() {
  const stored = localStorage.getItem(DISCOUNT_LIMIT_KEY)
  if (stored === null) return 0
  const value = Number(stored)
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : 0
}

export function savePharmacistDiscountLimit(limit: number) {
  if (!Number.isFinite(limit) || limit < 0 || limit > 100) {
    throw new Error('Discount limit must be between 0 and 100 percent.')
  }
  localStorage.setItem(DISCOUNT_LIMIT_KEY, String(limit))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeToSalesAuthorization(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
