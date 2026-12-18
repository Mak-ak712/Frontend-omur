import { useState, type FormEvent } from 'react'
import { ArrowLeft, Check, KeyRound, LockKeyhole } from 'lucide-react'
import { changePassword } from '../../api/auth.ts'
import './ChangePassword.css'

function ChangePassword({ onBack }: { onBack: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (next.length < 12) {
      setError('Use at least 12 characters.')
      return
    }
    if (next !== confirm) {
      setError('New passwords do not match.')
      return
    }

    setIsSaving(true)
    try {
      await changePassword({ currentPassword: current, newPassword: next })
      setCurrent('')
      setNext('')
      setConfirm('')
      setSuccess('Password updated. Other active sessions have been signed out.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update your password.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="change-password-page">
      <section className="change-password-card" aria-labelledby="change-password-title">
        <header><span className="change-password-brand-mark"><LockKeyhole size={19} /></span><span>Medi<span>Pro</span></span></header>
        <button type="button" className="change-password-back" onClick={onBack}><ArrowLeft size={14} />Back</button>
        <div className="change-password-body">
          <span className="change-password-icon"><KeyRound size={24} /></span>
          <p className="change-password-eyebrow">ACCOUNT SECURITY</p>
          <h1 id="change-password-title">Change Password</h1>
          <p>Enter your current password and choose a new one.</p>
          {success && <div className="change-password-success" role="status"><Check size={14} />{success}</div>}
          <form onSubmit={submit}>
            <label>Current password<input type="password" autoComplete="current-password" maxLength={128} value={current} onChange={(event) => setCurrent(event.target.value)} required /></label>
            <label>New password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={next} onChange={(event) => setNext(event.target.value)} required /></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></label>
            {error && <p className="change-password-error" role="alert">{error}</p>}
            <button type="submit" className="change-password-submit" disabled={isSaving}>{isSaving ? 'Updating...' : 'Update password'}</button>
          </form>
        </div>
      </section>
    </main>
  )
}
export default ChangePassword
