import { apiRequest, isApiRecord } from './client.ts'

export interface ApiPrescription {
  id: string
  reference: string
  branchId: string
  patient: string
  prescriber: string
  prescriptionDate: string | null
  strength: string
  dosage: string
  additionalNotes: string
  imagePath: string | null
  medicine: string
  instructions: string
  receivedAt: string
  status: 'Pending' | 'Under review' | 'Verified' | 'Ready for payment' | 'Dispensed' | 'Rejected'
  dispensingStatus: 'Not dispensed' | 'Partially dispensed' | 'Fully dispensed'
  verifiedById: string | null
  verifiedBy: string | null
  verifiedAt: string | null
  items: Array<{
    id: string
    medicine: string
    strength: string
    dosage: string
    instructions: string
    quantityPrescribed: number
    quantityDispensed: number
    additionalNotes: string
  }>
}

export async function listPrescriptions(): Promise<ApiPrescription[]> {
  const payload = await apiRequest('/pharmacy/prescriptions')
  if (!isApiRecord(payload) || !Array.isArray(payload.prescriptions)) {
    throw new Error('The server returned an invalid prescription list.')
  }
  return payload.prescriptions as ApiPrescription[]
}

export function createPrescription(input: {
  branchId: string
  patient: string
  prescriber: string
  prescriptionDate: string
  additionalNotes?: string
  imagePath?: string
  items: Array<{
    medicine: string
    strength: string
    dosage: string
    instructions: string
    quantityPrescribed: number
    additionalNotes: string
  }>
}) {
  return apiRequest('/pharmacy/prescriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export function updatePrescriptionStatus(
  id: string,
  status: ApiPrescription['status'],
) {
  return apiRequest(`/pharmacy/prescriptions/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}

export function createDispensingHandoff(input: {
  branchId: string
  patient: string
  prescriptionId?: string
  items: Array<{
    medicine: string
    quantity: number
    batchId: string
    batchNumber: string
    price: number
  }>
}) {
  return apiRequest('/pharmacy/handoffs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export interface ApiDispensingHandoff {
  id: string
  prescriptionId?: string
  branchId: string
  patient: string
  items: Array<{
    medicine: string
    quantity: number
    batchId: string
    batchNumber: string
    price: number
  }>
  status: 'Awaiting payment' | 'Paid'
  saleReference?: string
  createdAt: string
}

export async function listDispensingHandoffs(): Promise<ApiDispensingHandoff[]> {
  const payload = await apiRequest('/pharmacy/handoffs')
  if (!isApiRecord(payload) || !Array.isArray(payload.handoffs)) {
    throw new Error('The server returned an invalid dispensing handoff list.')
  }
  return payload.handoffs as ApiDispensingHandoff[]
}

export function completeDispensingHandoffPayment(id: string, saleReference: string) {
  return apiRequest(`/pharmacy/handoffs/${encodeURIComponent(id)}/pay`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saleReference }),
  })
}
