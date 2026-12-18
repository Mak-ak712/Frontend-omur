import { useState, type FormEvent } from 'react'
import { ArrowLeft, KeyRound, LockKeyhole, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import { requestPasswordReset } from '../../api/auth.ts'
import './PasswordRecovery.css'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSubmitting(true)
    try {
      setMessage(await requestPasswordReset(email.trim()))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not request a password reset.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="recovery-page">
      <section className="recovery-card" aria-labelledby="forgot-password-title">
        <span className="recovery-icon"><KeyRound size={23} /></span>
        <p className="recovery-eyebrow">ACCOUNT RECOVERY</p>
        <h1 id="forgot-password-title">Forgot your password?</h1>
        <p className="recovery-description">Enter the email address associated with your account. If it is active, we’ll send a one-time reset link.</p>
        <form onSubmit={submit}>
          <label htmlFor="recovery-email">Email address</label>
          <span className="recovery-input"><Mail size={16} /><input id="recovery-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></span>
          {error && <p className="recovery-feedback recovery-feedback--error" role="alert">{error}</p>}
          {message && <p className="recovery-feedback" role="status">{message}</p>}
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Sending...' : 'Send reset link'}</button>
        </form>
        <Link className="recovery-back" to="/login"><ArrowLeft size={14} /> Back to sign in</Link>
        <div className="recovery-security"><LockKeyhole size={13} /> Reset links expire after 30 minutes.</div>
      </section>
    </main>
  )
}
