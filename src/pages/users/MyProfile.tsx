import { useEffect, useState, type FormEvent } from 'react'
import { Check, Mail, MapPin, Pencil, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { getMyProfile, updateMyProfile, type ApiProfile } from '../../api/profile.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import './MyProfile.css'

export default function MyProfile({ onChangePassword, onBack }: { onChangePassword: () => void; onBack: () => void }) {
  const { user, updateUser } = useAuth()
  const [profile, setProfile] = useState<ApiProfile | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [editing, setEditing] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    getMyProfile()
      .then((record) => {
        if (!active) return
        setProfile(record)
        setName(record.name)
        setEmail(record.email)
        setPhone(record.phone)
      })
      .catch((loadError: unknown) => {
        if (active) {
          setProfile(null)
          setError(loadError instanceof Error ? loadError.message : 'Could not load your profile.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [loadAttempt])

  const cancelEditing = () => {
    if (profile) {
      setName(profile.name)
      setEmail(profile.email)
      setPhone(profile.phone)
    }
    setError('')
    setEditing(false)
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const updatedName = name.trim()
    const updatedEmail = email.trim()
    const updatedPhone = phone.trim()
    if (!updatedName) {
      setError('Enter your full name.')
      return
    }

    setIsSaving(true)
    try {
      const updated = await updateMyProfile({ name: updatedName, email: updatedEmail, phone: updatedPhone })
      setProfile(updated)
      setName(updated.name)
      setEmail(updated.email)
      setPhone(updated.phone)
      updateUser(updated)
      setEditing(false)
      setMessage('Profile updated successfully.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update your profile.')
    } finally {
      setIsSaving(false)
    }
  }

  const initials = (profile?.name ?? user?.name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const roleLabel = profile?.role.toLowerCase().replaceAll('_', ' ') ?? user?.role.toLowerCase().replaceAll('_', ' ')

  return (
    <section className="my-profile-page">
      <div className="my-profile-heading">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>My Profile</b></div><h1>My Profile</h1><p>View and manage your personal account information.</p></div>
        <button type="button" onClick={onBack}>Back to dashboard</button>
      </div>
      {message && <div className="my-profile-feedback" role="status">{message}</div>}
      {error && <div className="my-profile-feedback" role="alert">{error}</div>}
      {isLoading ? <p role="status">Loading profile...</p> : profile && (
        <div className="my-profile-layout">
          <aside className="my-profile-card">
            <div className="my-profile-avatar">{initials}</div>
            <h2>{profile.name}</h2>
            <p>{roleLabel}</p>
            <span><i />Active account</span>
            <div className="my-profile-card-actions">
              <button type="button" disabled={isSaving} onClick={() => editing ? cancelEditing() : setEditing(true)}><Pencil size={14} />{editing ? 'Cancel editing' : 'Edit profile'}</button>
              <button type="button" onClick={onChangePassword}>Change password</button>
            </div>
          </aside>
          <section className="my-profile-details">
            <header><div><h2>Personal information</h2><p>Account details and workspace role.</p></div><span><ShieldCheck size={15} />Verified</span></header>
            {editing ? (
              <form onSubmit={saveProfile}>
                <label htmlFor="profile-name">Full name<input id="profile-name" required maxLength={120} value={name} disabled={isSaving} onChange={(event) => setName(event.target.value)} /></label>
                <label htmlFor="profile-email">Email address<input id="profile-email" type="email" required maxLength={254} value={email} disabled={isSaving} onChange={(event) => setEmail(event.target.value)} /></label>
                <label htmlFor="profile-phone">Phone number<input id="profile-phone" maxLength={30} value={phone} disabled={isSaving} onChange={(event) => setPhone(event.target.value)} /></label>
                <button type="submit" disabled={isSaving}><Check size={14} />{isSaving ? 'Saving...' : 'Save changes'}</button>
              </form>
            ) : (
              <div className="my-profile-info">
                <div><span><UserRound size={14} /></span><small>Full name</small><b>{profile.name}</b></div>
                <div><span><Mail size={14} /></span><small>Email address</small><b>{profile.email}</b></div>
                <div><span><Phone size={14} /></span><small>Phone number</small><b>{profile.phone || 'Not provided'}</b></div>
                <div><span><MapPin size={14} /></span><small>Primary branch</small><b>{profile.branchName ?? 'Company-wide'}</b></div>
              </div>
            )}
          </section>
        </div>
      )}
      {!isLoading && !profile && error && <button className="my-profile-retry-button" type="button" onClick={() => { setError(''); setIsLoading(true); setLoadAttempt((attempt) => attempt + 1) }}>Try loading again</button>}
    </section>
  )
}
