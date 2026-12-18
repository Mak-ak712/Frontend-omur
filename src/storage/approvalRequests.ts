import type { UserRecord } from './userDirectory.ts'

export type ApprovalRequestType = 'branch-create' | 'user-access' | 'medicine-create' | 'sale-refund'
export type ApprovalRequestStatus = 'Pending' | 'Approved' | 'Rejected'

export interface UserAccessApprovalPayload {
  action: 'create' | 'update' | 'delete'
  user: UserRecord
  targetId: number | null
}

export interface BranchCreateApprovalPayload {
  name: string
  location: string
}

export interface SaleRefundApprovalPayload {
  saleReference: string
  branchId: string
  reason: string
}

export interface ApprovalRequest<T = unknown> {
  id: string
  type: ApprovalRequestType
  title: string
  description: string
  requester: string
  createdAt: string
  status: ApprovalRequestStatus
  payload: T
}

const STORAGE_KEY = 'omur.approval-requests.v1'
const UPDATE_EVENT = 'omur:approval-requests-updated'

export function getApprovalRequests<T = unknown>(): ApprovalRequest<T>[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return []
  const parsed: unknown = JSON.parse(stored)
  return Array.isArray(parsed) ? parsed as ApprovalRequest<T>[] : []
}

function saveApprovalRequests(requests: ApprovalRequest[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function submitApprovalRequest<T>(request: Omit<ApprovalRequest<T>, 'id' | 'createdAt' | 'status'>) {
  const nextRequest: ApprovalRequest<T> = {
    ...request,
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    createdAt: new Date().toISOString(),
    status: 'Pending',
  }
  saveApprovalRequests([...getApprovalRequests(), nextRequest])
  return nextRequest
}

export function resolveApprovalRequest(id: string, status: Exclude<ApprovalRequestStatus, 'Pending'>) {
  saveApprovalRequests(getApprovalRequests().map((request) => request.id === id ? { ...request, status } : request))
}

export function subscribeToApprovalRequests(listener: () => void) {
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
