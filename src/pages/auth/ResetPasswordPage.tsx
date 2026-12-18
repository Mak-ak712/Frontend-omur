import { useState, type FormEvent } from 'react'
import { ArrowLeft, Check, KeyRound, LockKeyhole } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { confirmPasswordReset } from '../../api/auth.ts'
import './PasswordRecovery.css'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 12) {
      setError('Use at least 12 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      setMessage(await confirmPasswordReset({ token, password }))
      setPassword('')
      setConfirm('')
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Could not reset your password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="recovery-page">
      <section className="recovery-card" aria-labelledby="reset-password-title">
        <span className="recovery-icon"><KeyRound size={23} /></span>
        <p className="recovery-eyebrow">ACCOUNT RECOVERY</p>
        <h1 id="reset-password-title">Set a new password</h1>
        {!token ? (
          <p className="recovery-feedback recovery-feedback--error" role="alert">This reset link is missing or invalid. Request a new one to continue.</p>
        ) : message ? (
          <p className="recovery-feedback" role="status"><Check size={14} /> {message}</p>
        ) : (
          <>
            <p className="recovery-description">Choose a new password with at least 12 characters.</p>
            <form onSubmit={submit}>
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
              <label htmlFor="confirm-password">Confirm new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
              {error && <p className="recovery-feedback recovery-feedback--error" role="alert">{error}</p>}
              <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Updating...' : 'Reset password'}</button>
            </form>
          </>
        )}
        <Link className="recovery-back" to="/login"><ArrowLeft size={14} /> Back to sign in</Link>
        <div className="recovery-security"><LockKeyhole size={13} /> Reset links can only be used once.</div>
      </section>
    </main>
  )
}
