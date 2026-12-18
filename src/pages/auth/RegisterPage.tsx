import { useState, type FormEvent } from 'react'
import { ArrowLeft, Check, Pill, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { createAccessRequest, type RequestedStaffRole } from '../../api/accessRequests.ts'
import './RegisterPage.css'

function isRequestedStaffRole(value: string): value is RequestedStaffRole {
  return value === 'MANAGER' || value === 'PHARMACIST' || value === 'INVENTORY_STAFF'
}

function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [requestedRole, setRequestedRole] = useState<RequestedStaffRole>('PHARMACIST')
  const [requestedBranch, setRequestedBranch] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await createAccessRequest({ name: name.trim(), email: email.trim(), requestedRole, requestedBranch: requestedBranch.trim() })
      setSubmitted(true)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit your access request.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="register-page">
      <section className="register-card" aria-labelledby="register-title">
        <Link className="register-brand" to="/" aria-label="Ömür home">
          <span><Pill size={22} /></span>
          <strong>Ömür</strong>
        </Link>
        <div className="register-icon"><ShieldCheck size={25} /></div>
        <p className="register-eyebrow">GET STARTED</p>
        <h1 id="register-title">Request Ömür access</h1>
        {submitted ? (
          <div className="register-notice register-notice--success" role="status"><Check size={17} /><span>Your request was sent for Owner review. An account is not created until an Owner approves and sets it up.</span></div>
        ) : (
          <>
            <p className="register-description">Send an access request to the pharmacy Owner. Accounts are created after an Owner reviews the requested role and branch.</p>
            <form className="register-form" onSubmit={submit}>
              <label htmlFor="request-name">Full name</label>
              <input id="request-name" autoComplete="name" maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} />
              <label htmlFor="request-email">Email address</label>
              <input id="request-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
              <label htmlFor="request-role">Requested role</label>
              <select id="request-role" value={requestedRole} onChange={(event) => {
                if (isRequestedStaffRole(event.target.value)) setRequestedRole(event.target.value)
              }}>
                <option value="MANAGER">Branch manager</option>
                <option value="PHARMACIST">Pharmacist</option>
                <option value="INVENTORY_STAFF">Inventory staff</option>
              </select>
              <label htmlFor="request-branch">Requested branch (optional)</label>
              <input id="request-branch" maxLength={120} value={requestedBranch} onChange={(event) => setRequestedBranch(event.target.value)} />
              {error && <p className="register-error" role="alert">{error}</p>}
              <button className="register-contact" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Sending request...' : 'Submit access request'}</button>
            </form>
          </>
        )}
        <Link className="register-back" to="/login"><ArrowLeft size={15} /> Back to login</Link>
      </section>
    </main>
  )
}

export default RegisterPage
