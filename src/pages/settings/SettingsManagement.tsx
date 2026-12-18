import { useEffect, useState, type FormEvent } from 'react'
import { Bell, Building2, Check, ChevronDown, LockKeyhole, MonitorCog, Palette, ShieldCheck, UserRound, X } from 'lucide-react'
import './SettingsManagement.css'
import { useAuth } from '../../context/AuthContext.tsx'
import { revokeOtherSessions } from '../../api/auth.ts'
import { getMyProfile, updateMyProfile } from '../../api/profile.ts'
import { getOrganizationSettings, saveOrganizationSettings, type OrganizationSettings } from '../../api/settings.ts'
import { getPreferences, savePreferences } from '../../api/workflow.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'

type SettingsSection = 'Profile' | 'Organization' | 'Notifications' | 'Security' | 'Preferences'

function SettingsManagement({ onNavigateHome, onChangePassword }: { onNavigateHome: () => void; onChangePassword: () => void }) {
  const { user, updateUser } = useAuth()
  const { updateTimeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const [section, setSection] = useState<SettingsSection>('Profile')
  const [fullName, setFullName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState('')
  const [organization, setOrganization] = useState<OrganizationSettings>({
    name: '',
    currency: 'ETB',
    timezone: 'East Africa Time',
    language: 'English',
  })
  const [lowStock, setLowStock] = useState(true)
  const [expiryAlerts, setExpiryAlerts] = useState(true)
  const [dailySummary, setDailySummary] = useState(false)
  const [theme, setTheme] = useState('Light')
  const [compactTables, setCompactTables] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let active = true
    getMyProfile()
      .then((profile) => {
        if (!active) return
        setFullName(profile.name)
        setEmail(profile.email)
        setPhone(profile.phone)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load profile settings.')
      })
    return () => { active = false }
  }, [user?.id])

  useEffect(() => {
    let active = true
    getPreferences()
      .then((preferences) => {
        if (!active) return
        setLowStock(preferences.lowStock)
        setExpiryAlerts(preferences.expiryAlerts)
        setDailySummary(preferences.dailySummary)
        setCompactTables(preferences.compactTables)
        setTheme(preferences.theme)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load preferences.')
      })
    return () => { active = false }
  }, [user?.id])

  useEffect(() => {
    if (!isOwner) return
    let active = true
    getOrganizationSettings()
      .then((settings) => { if (active) setOrganization(settings) })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load organization settings.')
      })
    return () => { active = false }
  }, [isOwner])

  const sectionItems: Array<{ label: SettingsSection; icon: typeof UserRound }> = [
    { label: 'Profile', icon: UserRound },
    ...(isOwner ? [{ label: 'Organization' as const, icon: Building2 }] : []),
    { label: 'Notifications', icon: Bell },
    { label: 'Security', icon: ShieldCheck },
    { label: 'Preferences', icon: Palette },
  ]

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSaving(true)
    setMessage('')
    setError('')
    try {
      if (section === 'Profile') {
        const profile = await updateMyProfile({ name: fullName, email, phone })
        updateUser(profile)
        setFullName(profile.name)
        setEmail(profile.email)
        setPhone(profile.phone)
      } else if (section === 'Organization') {
        if (!isOwner) throw new Error('Only an Owner can change organization settings.')
        const savedOrganization = await saveOrganizationSettings(organization)
        setOrganization(savedOrganization)
        updateTimeZone(savedOrganization.timezone)
      } else {
        await savePreferences({ lowStock, expiryAlerts, dailySummary, compactTables, theme })
      }
      setMessage(`${section} settings saved successfully.`)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : `Could not save ${section.toLowerCase()} settings.`)
    } finally {
      setIsSaving(false)
    }
  }

  const signOutOtherSessions = async () => {
    setMessage('')
    setError('')
    try {
      const revoked = await revokeOtherSessions()
      setMessage(revoked === 0 ? 'No other active sessions were found.' : `${revoked} other session${revoked === 1 ? '' : 's'} signed out.`)
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : 'Could not sign out other sessions.')
    }
  }

  const initials = (fullName || user?.name || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const roleLabel = user?.role.toLowerCase().replaceAll('_', ' ') ?? 'Staff'

  return (
    <section className="settings-page" aria-labelledby="settings-title">
      <div className="settings-heading-row">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Settings</b></div><h1 id="settings-title">Settings</h1><p>Manage your account and pharmacy preferences.</p></div>
        <button className="settings-back-button" type="button" onClick={onNavigateHome}>Back to dashboard</button>
      </div>

      {message && <div className="settings-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}
      {error && <div className="settings-feedback" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X size={14} /></button></div>}

      <div className="settings-workspace">
        <nav className="settings-section-nav" aria-label="Settings sections">
          {sectionItems.map(({ label, icon: Icon }) => <button key={label} type="button" className={section === label ? 'settings-section-button settings-section-button--active' : 'settings-section-button'} aria-current={section === label ? 'page' : undefined} onClick={() => { setSection(label); setMessage(''); setError('') }}><Icon size={15} /><span>{label}</span></button>)}
        </nav>

        <form className="settings-panel" onSubmit={saveSettings}>
          {section === 'Profile' && <>
            <div className="settings-panel-heading"><span className="settings-panel-icon"><UserRound size={17} /></span><div><h2>Profile information</h2><p>These details are used for your account and sign-in.</p></div></div>
            <div className="settings-profile-row"><div className="settings-avatar">{initials}</div><div><b>{fullName || user?.name}</b><p>{roleLabel}{user?.branchName ? ` · ${user.branchName}` : ''}</p></div></div>
            <div className="settings-form-grid"><div><label htmlFor="settings-full-name">Full name</label><input id="settings-full-name" required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} /></div><div><label htmlFor="settings-email">Email address</label><input id="settings-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></div><div><label htmlFor="settings-phone">Phone number</label><input id="settings-phone" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></div><div><label>Role</label><input value={roleLabel} readOnly /></div></div>
          </>}

          {section === 'Organization' && <>
            <div className="settings-panel-heading"><span className="settings-panel-icon"><Building2 size={17} /></span><div><h2>Organization details</h2><p>These defaults are shared across pharmacy branches.</p></div></div>
            <div className="settings-form-grid"><div><label htmlFor="settings-organization">Organization name</label><input id="settings-organization" required maxLength={120} value={organization.name} onChange={(event) => setOrganization((current) => ({ ...current, name: event.target.value }))} /></div><div><label htmlFor="settings-currency">Default currency</label><label className="settings-select-wrap"><select id="settings-currency" value={organization.currency} onChange={(event) => setOrganization((current) => ({ ...current, currency: event.target.value as OrganizationSettings['currency'] }))}><option>ETB</option></select><ChevronDown size={13} /></label></div><div><label htmlFor="settings-timezone">Timezone</label><label className="settings-select-wrap"><select id="settings-timezone" value={organization.timezone} onChange={(event) => setOrganization((current) => ({ ...current, timezone: event.target.value as OrganizationSettings['timezone'] }))}><option>East Africa Time</option><option>Central Africa Time</option><option>UTC</option></select><ChevronDown size={13} /></label></div><div><label htmlFor="settings-language">Language</label><label className="settings-select-wrap"><select id="settings-language" value={organization.language} onChange={(event) => setOrganization((current) => ({ ...current, language: event.target.value as OrganizationSettings['language'] }))}><option>English</option><option>Amharic</option><option>Swahili</option></select><ChevronDown size={13} /></label></div></div>
          </>}

          {section === 'Notifications' && <>
            <div className="settings-panel-heading"><span className="settings-panel-icon"><Bell size={17} /></span><div><h2>Notification preferences</h2><p>Choose which operational alerts you want to receive.</p></div></div>
            <div className="settings-toggle-list"><label><span><b>Low stock alerts</b><small>Notify when a medicine reaches its reorder level.</small></span><input type="checkbox" checked={lowStock} onChange={(event) => setLowStock(event.target.checked)} /><i /></label><label><span><b>Expiry warnings</b><small>Receive alerts for expiring and expired batches.</small></span><input type="checkbox" checked={expiryAlerts} onChange={(event) => setExpiryAlerts(event.target.checked)} /><i /></label><label><span><b>Daily summary</b><small>Save your preference for daily pharmacy activity summaries.</small></span><input type="checkbox" checked={dailySummary} onChange={(event) => setDailySummary(event.target.checked)} /><i /></label></div>
          </>}

          {section === 'Security' && <>
            <div className="settings-panel-heading"><span className="settings-panel-icon"><ShieldCheck size={17} /></span><div><h2>Security</h2><p>Manage your password and active sign-in sessions.</p></div></div>
            <div className="settings-security-card"><span className="settings-security-icon"><LockKeyhole size={17} /></span><div><b>Password</b><p>Update your password through the secure password form.</p></div><button type="button" className="settings-secondary-button" onClick={onChangePassword}>Change password</button></div>
            <div className="settings-toggle-card"><span><b>Two-factor authentication</b><small>Multi-factor authentication is not yet available in this workspace.</small></span></div>
            <div className="settings-session-row"><span><b>Other active sessions</b><small>Sign out sessions on your other devices.</small></span><button type="button" className="settings-secondary-button" onClick={signOutOtherSessions}>Sign out others</button></div>
          </>}

          {section === 'Preferences' && <>
            <div className="settings-panel-heading"><span className="settings-panel-icon"><MonitorCog size={17} /></span><div><h2>Workspace preferences</h2><p>Personalize the Ömür interface for your workflow.</p></div></div>
            <div className="settings-form-grid"><div><label htmlFor="settings-theme">Interface theme</label><label className="settings-select-wrap"><select id="settings-theme" value={theme} onChange={(event) => setTheme(event.target.value)}><option>Light</option><option>Soft contrast</option><option>Dark</option></select><ChevronDown size={13} /></label></div><div><label htmlFor="settings-density">Table density</label><label className="settings-select-wrap"><select id="settings-density" value={compactTables ? 'Compact' : 'Comfortable'} onChange={(event) => setCompactTables(event.target.value === 'Compact')}><option>Comfortable</option><option>Compact</option></select><ChevronDown size={13} /></label></div></div>
            <label className="settings-toggle-card"><span><b>Compact tables</b><small>Show more table rows with tighter spacing.</small></span><input type="checkbox" checked={compactTables} onChange={(event) => setCompactTables(event.target.checked)} /><i /></label>
          </>}

          {section !== 'Security' && <div className="settings-save-row"><span>{section === 'Organization' ? 'Organization details are shared across branches.' : 'Changes are saved to your account.'}</span><button type="submit" className="settings-save-button" disabled={isSaving}><Check size={14} />{isSaving ? 'Saving...' : 'Save changes'}</button></div>}
        </form>
      </div>
    </section>
  )
}

export default SettingsManagement
