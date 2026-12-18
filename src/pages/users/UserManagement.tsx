import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Mail, Pencil, Plus, Search, ShieldCheck, Trash2, UserRound, Users, X } from 'lucide-react'
import './UserManagement.css'
import { listApiBranches, type ApiBranch } from '../../api/branches.ts'
import { createStaffUser, listStaffUsers, updateStaffUser, type AssignableStaffRole, type StaffRole, type StaffStatus, type StaffUser } from '../../api/staff.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import '../ManagementModals.css'

const staffRoles: AssignableStaffRole[] = ['MANAGER', 'PHARMACIST', 'INVENTORY_STAFF']

function isStaffRole(value: string): value is StaffRole {
  return value === 'OWNER' || staffRoles.some((role) => role === value)
}

function roleLabel(role: StaffRole) {
  if (role === 'OWNER') return 'Administrator'
  if (role === 'MANAGER') return 'Manager'
  if (role === 'PHARMACIST') return 'Pharmacist'
  return 'Inventory Staff'
}

function roleClass(role: StaffRole) {
  if (role === 'OWNER') return 'administrator'
  return role.toLowerCase().replace('_', '-')
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

interface UserManagementProps {
  onNavigateHome: () => void
  dashboardDialog?: boolean
  onClose?: () => void
}

function UserManagement({ onNavigateHome, dashboardDialog = false, onClose }: UserManagementProps) {
  const { user } = useAuth()
  const isOwner = user?.role === 'OWNER'
  const isBranchManager = user?.role === 'MANAGER'
  const branchName = user?.branchName ?? ''
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [users, setUsers] = useState<StaffUser[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<StaffRole | 'All roles'>('All roles')
  const [editorOpen, setEditorOpen] = useState(dashboardDialog)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDeactivate, setPendingDeactivate] = useState<StaffUser | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AssignableStaffRole>('PHARMACIST')
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState<StaffStatus>('ACTIVE')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([listStaffUsers(), listApiBranches()])
      .then(([staff, branchList]) => {
        if (!active) return
        setUsers(staff)
        setBranches(branchList)
        if (dashboardDialog) setBranchId((current) => current || branchList.find((item) => item.active)?.id || '')
        setLoadError('')
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(errorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [dashboardDialog])

  const visibleUsers = users
  const filteredUsers = visibleUsers.filter((item) =>
    `${item.name} ${item.email} ${item.branchName ?? 'All branches'}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (roleFilter === 'All roles' || item.role === roleFilter),
  )

  const openNew = () => {
    setEditingId(null)
    setName('')
    setEmail('')
    setRole('PHARMACIST')
    setBranchId(branches.find((item) => item.active)?.id ?? '')
    setStatus('ACTIVE')
    setPassword('')
    setPasswordConfirmation('')
    setError('')
    setEditorOpen(true)
  }

  const closeEditor = () => {
    setEditorOpen(false)
    onClose?.()
  }

  const openEdit = (target: StaffUser) => {
    if (!isOwner || target.role === 'OWNER') return
    setEditingId(target.id)
    setName(target.name)
    setEmail(target.email)
    setRole(target.role)
    setBranchId(target.branchId ?? '')
    setStatus(target.status)
    setPassword('')
    setPasswordConfirmation('')
    setError('')
    setEditorOpen(true)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!name.trim() || !email.trim()) {
      setError('Name and email are required.')
      return
    }
    if (role !== 'INVENTORY_STAFF' && !branchId) {
      setError('Choose a branch for this staff role.')
      return
    }
    if (editingId === null && (password.length < 12 || password.length > 128)) {
      setError('The initial password must be between 12 and 128 characters.')
      return
    }
    if (editingId === null && password !== passwordConfirmation) {
      setError('The password and confirmation do not match.')
      return
    }

    const userInput = {
      name: name.trim(),
      email: email.trim(),
      role,
      branchId: role === 'INVENTORY_STAFF' ? null : branchId,
      status,
    }

    try {
      const savedUser = editingId === null
        ? await createStaffUser({ ...userInput, password })
        : await updateStaffUser(editingId, userInput)
      setUsers((current) => {
        const next = editingId === null
          ? [...current, savedUser]
          : current.map((item) => item.id === savedUser.id ? savedUser : item)
        return next.sort((left, right) => left.name.localeCompare(right.name))
      })
      setMessage(`${savedUser.name} ${editingId === null ? 'added' : 'updated'}.`)
      closeEditor()
    } catch (requestError) {
      setError(errorMessage(requestError))
    }
  }

  const deactivate = async () => {
    const target = pendingDeactivate
    if (!target || !isOwner || target.role === 'OWNER') return

    setError('')
    try {
      const savedUser = await updateStaffUser(target.id, {
        name: target.name,
        email: target.email,
        role: target.role,
        branchId: target.branchId,
        status: 'INACTIVE',
      })
      setUsers((current) => current.map((item) => item.id === savedUser.id ? savedUser : item))
      setMessage(`${target.name} deactivated. They will lose access immediately.`)
      setPendingDeactivate(null)
    } catch (requestError) {
      setError(errorMessage(requestError))
    }
  }

  const handleRoleChange = (value: string) => {
    const nextRole = staffRoles.find((candidate) => candidate === value)
    if (nextRole) setRole(nextRole)
  }

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value === 'All roles' ? value : isStaffRole(value) ? value : 'All roles')
  }

  return (
    <section className={`users-page${dashboardDialog ? ' users-page--dialog-only' : ''}`} aria-labelledby="users-title">
      <div className="users-heading">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Staff Management</b></div>
          <h1 id="users-title">{isBranchManager ? 'Branch Staff' : 'Staff Management'}</h1>
          <p>{isBranchManager ? `View staff assigned to ${branchName}. Ask the Owner to add or change accounts.` : 'Manage staff accounts and branch assignments across the organization.'}</p>
        </div>
        {isOwner && <button className="users-add" type="button" onClick={openNew}><Plus size={15} />Add user</button>}
      </div>

      {message && <div className="users-feedback" role="status">{message}<button type="button" onClick={() => setMessage('')} aria-label="Dismiss"><X size={14} /></button></div>}
      {loadError && <p className="users-error" role="alert">Could not load staff data: {loadError}</p>}

      <section className="users-summary" aria-label="Staff totals">
        <article><span className="users-summary-icon"><Users size={17} /></span><div><small>{isBranchManager ? 'Branch employees' : 'Total users'}</small><strong>{visibleUsers.length}</strong></div></article>
        <article><span className="users-summary-icon users-summary-icon--green"><ShieldCheck size={17} /></span><div><small>Active users</small><strong>{visibleUsers.filter((item) => item.status === 'ACTIVE').length}</strong></div></article>
        <article><span className="users-summary-icon users-summary-icon--amber"><UserRound size={17} /></span><div><small>Inactive users</small><strong>{visibleUsers.filter((item) => item.status === 'INACTIVE').length}</strong></div></article>
      </section>

      <section className="users-panel">
        <div className="users-toolbar">
          <div><h2>{isBranchManager ? `${branchName} team` : 'All staff'}</h2><p>{loading ? 'Loading staff…' : `${filteredUsers.length} users found`}</p></div>
          <div className="users-controls">
            <label><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search staff" /></label>
            <label><select value={roleFilter} onChange={(event) => handleRoleFilterChange(event.target.value)} aria-label="Filter role"><option>All roles</option>{staffRoles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}{isOwner && <option value="OWNER">Administrator</option>}</select><ChevronDown size={12} /></label>
          </div>
        </div>

        <div className="users-table-scroll">
          <table className="users-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {filteredUsers.map((item) => (
                <tr key={item.id}>
                  <td><span className="user-name"><span>{item.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><b>{item.name}</b></span></td>
                  <td><span className="user-email"><Mail size={12} />{item.email}</span></td>
                  <td><span className={`user-role user-role--${roleClass(item.role)}`}>{roleLabel(item.role)}</span></td>
                  <td>{item.branchName ?? 'All branches'}</td>
                  <td><span className={`user-status user-status--${item.status.toLowerCase()}`}><i />{item.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="user-actions">
                      {isOwner && item.role !== 'OWNER' && <><button type="button" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}><Pencil size={13} /></button>{item.status === 'ACTIVE' && <button type="button" onClick={() => { setError(''); setPendingDeactivate(item) }} aria-label={`Deactivate ${item.name}`}><Trash2 size={13} /></button>}</>}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredUsers.length === 0 && <tr><td colSpan={6} className="users-empty">No staff members match your filters.</td></tr>}
              {loading && <tr><td colSpan={6} className="users-empty">Loading staff records…</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="users-footer"><span>Showing <b>{filteredUsers.length}</b> of <b>{visibleUsers.length}</b> users</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>

      {pendingDeactivate && <div className="users-modal-backdrop"><section className="users-confirm" role="alertdialog" aria-modal="true" aria-labelledby="deactivate-user-title"><span><Trash2 size={20} /></span><h2 id="deactivate-user-title">Deactivate staff account?</h2><p>{pendingDeactivate.name} will lose access immediately. Their account and history will be retained.</p>{error && <p className="users-error" role="alert">{error}</p>}<div><button type="button" onClick={() => setPendingDeactivate(null)}>Cancel</button><button type="button" className="users-delete-confirm" onClick={() => void deactivate()}>Deactivate</button></div></section></div>}

      {editorOpen && createPortal(<div className="users-modal-backdrop users-modal-backdrop--editor"><section className="users-editor" role="dialog" aria-modal="true" aria-labelledby="user-editor-title">
        <header><span><ShieldCheck size={18} /></span><div><h2 id="user-editor-title">{editingId !== null ? 'Edit staff member' : 'Add user'}</h2><p>{editingId !== null ? 'Update this account’s role, branch, or access.' : 'Set the account details and initial password.'}</p></div><button type="button" onClick={closeEditor} aria-label="Close"><X size={17} /></button></header>
        <form onSubmit={(event) => void save(event)}>
          <label htmlFor="user-name">Full name</label><input id="user-name" value={name} onChange={(event) => setName(event.target.value)} autoFocus maxLength={120} required />
          <label htmlFor="user-email">Email address</label><input id="user-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
          {editingId === null && <>
            <label htmlFor="user-password">Initial password</label><input id="user-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={128} required />
            <label htmlFor="user-password-confirmation">Confirm initial password</label><input id="user-password-confirmation" type="password" autoComplete="new-password" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} minLength={12} maxLength={128} required />
            <p className="users-password-note">Use at least 12 characters and share the initial password securely with the staff member.</p>
          </>}
          <div className="users-form-grid">
            <div><label htmlFor="user-role">Role</label><select id="user-role" value={role} onChange={(event) => handleRoleChange(event.target.value)}>{staffRoles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}</select></div>
            <div><label htmlFor="user-status">Status</label><select id="user-status" value={status} onChange={(event) => setStatus(event.target.value === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></div>
          </div>
          {role === 'INVENTORY_STAFF'
            ? <><label htmlFor="user-branch-fixed">Branch coverage</label><input id="user-branch-fixed" value="All branches" readOnly /></>
            : <><label htmlFor="user-branch">Branch</label><select id="user-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)} required><option value="" disabled>Select a branch</option>{branches.filter((item) => item.active || item.id === branchId).map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? '' : ' (Inactive)'}</option>)}</select></>}
          {error && <p className="users-error" role="alert">{error}</p>}
          <div className="users-modal-actions"><button type="button" onClick={closeEditor}>Cancel</button><button type="submit" className="users-save"><Check size={14} />{editingId !== null ? 'Save changes' : 'Add user'}</button></div>
        </form>
      </section></div>, document.body)}
    </section>
  )
}

export default UserManagement
