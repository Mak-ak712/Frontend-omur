import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Building2, Check, ChevronDown, CircleCheck, CircleX, MapPin, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { createApiBranch, deleteApiBranch, listApiBranches, updateApiBranch, type ApiBranch } from '../../api/branches.ts'
import { createApproval } from '../../api/workflow.ts'
import './BranchManagement.css'
import '../ManagementModals.css'

interface BranchManagementProps {
  onNavigateHome: () => void
}

function BranchManagement({ onNavigateHome }: BranchManagementProps) {
  const { user } = useAuth()
  const isOwner = user?.role === 'OWNER'
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [active, setActive] = useState(true)
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    listApiBranches()
      .then((records) => {
        if (active) setBranches(records)
      })
      .catch((error) => setFormError(error instanceof Error ? error.message : 'Could not load branches.'))
    return () => { active = false }
  }, [])

  const refreshBranches = async () => setBranches(await listApiBranches())

  const activeCount = branches.filter((branch) => branch.active).length
  const inactiveCount = branches.length - activeCount
  const filteredBranches = branches.filter((branch) => {
    const matchesQuery = `${branch.name} ${branch.location}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesStatus = statusFilter === 'All statuses' || (statusFilter === 'Active' ? branch.active : !branch.active)
    return matchesQuery && matchesStatus
  })

  const openNewBranch = () => {
    setIsEditorOpen(true)
    setEditingId(null)
    setName('')
    setLocation('')
    setActive(true)
    setFormError('')
  }

  const openEditBranch = (branch: (typeof branches)[number]) => {
    setIsEditorOpen(true)
    setEditingId(branch.id)
    setName(branch.name)
    setLocation(branch.location)
    setActive(branch.active)
    setFormError('')
  }

  const closeEditor = () => {
    setIsEditorOpen(false)
    setEditingId(null)
    setFormError('')
  }

  const saveBranch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !location.trim()) {
      setFormError('Enter both a branch name and location.')
      return
    }

    const duplicate = branches.some((branch) => branch.id !== editingId && branch.name.toLowerCase() === name.trim().toLowerCase())
    if (duplicate) {
      setFormError('A branch with that name already exists.')
      return
    }

    try {
      if (editingId !== null) {
        await updateApiBranch(editingId, { name: name.trim(), location: location.trim(), active })
        setMessage(`${name.trim()} has been updated.`)
      } else if (isOwner) {
        await createApiBranch({ name: name.trim(), location: location.trim(), active })
        setMessage(`${name.trim()} has been added.`)
      } else {
        await createApproval({
          type: 'branch-create',
          title: `New branch: ${name.trim()}`,
          description: location.trim(),
          payload: { name: name.trim(), location: location.trim() },
        })
        setMessage(`${name.trim()} has been submitted for Owner approval.`)
      }
      await refreshBranches()
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Could not save this branch.')
      return
    }
    closeEditor()
  }

  const confirmDelete = async () => {
    const branch = branches.find((item) => item.id === pendingDelete)
    if (!branch) return
    try {
      await deleteApiBranch(branch.id)
      await refreshBranches()
      setMessage(`${branch.name} has been removed.`)
    } catch (deleteError) {
      setFormError(deleteError instanceof Error ? deleteError.message : 'Could not remove this branch.')
      setPendingDelete(null)
      return
    }
    setPendingDelete(null)
  }

  return (
    <section className="branch-page" aria-labelledby="branch-page-title">
      <div className="branch-heading-row">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Branch Management</b></div>
          <h1 id="branch-page-title">Branch Management</h1>
          <p>{isOwner ? 'Manage your pharmacy locations and branch status.' : 'Review your locations or request a new branch for Owner approval.'}</p>
        </div>
        <button className="branch-add-button" type="button" onClick={openNewBranch}><Plus size={16} /> {isOwner ? 'Add branch' : 'Request branch'}</button>
      </div>

      {message && <div className="branch-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="branch-summary" aria-label="Branch totals">
        <article className="branch-summary-card"><span className="branch-summary-icon branch-summary-icon--all"><Building2 size={17} /></span><div><small>Total branches</small><strong>{branches.length}</strong></div><span className="branch-summary-note">Locations</span></article>
        <article className="branch-summary-card"><span className="branch-summary-icon branch-summary-icon--active"><CircleCheck size={17} /></span><div><small>Active branches</small><strong>{activeCount}</strong></div><span className="branch-summary-note">Operational</span></article>
        <article className="branch-summary-card"><span className="branch-summary-icon branch-summary-icon--inactive"><CircleX size={17} /></span><div><small>Inactive branches</small><strong>{inactiveCount}</strong></div><span className="branch-summary-note">Not operating</span></article>
      </section>

      <section className="branch-table-panel" aria-label="Branch directory">
        <div className="branch-table-heading">
          <div><h2>All branches</h2><p>{branches.length} locations in your organization</p></div>
          <div className="branch-table-controls">
            <label className="branch-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search branches" aria-label="Search branches" /></label>
            <label className="branch-filter"><SlidersHorizontal size={14} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter branches by status"><option>All statuses</option><option>Active</option><option>Inactive</option></select><ChevronDown size={13} /></label>
          </div>
        </div>

        <div className="branch-table-scroll">
          <table className="branch-table">
            <thead><tr><th scope="col">Branch name</th><th scope="col">Location</th><th scope="col">Status</th><th scope="col" className="branch-actions-heading">Actions</th></tr></thead>
            <tbody>
              {filteredBranches.map((branch) => (
                <tr key={branch.id}>
                  <td><span className="branch-name-cell"><span className="branch-row-icon"><Building2 size={15} /></span><span><b>{branch.name}</b><small>Branch ID {branch.id}</small></span></span></td>
                  <td><span className="branch-location"><MapPin size={14} />{branch.location}</span></td>
                  <td><span className={`branch-status${branch.active ? ' branch-status--active' : ' branch-status--inactive'}`}><i />{branch.active ? 'Active' : 'Inactive'}</span></td>
                  <td><div className="branch-row-actions">{isOwner && <><button type="button" className="branch-icon-button branch-icon-button--edit" aria-label={`Edit ${branch.name}`} onClick={() => openEditBranch(branch)}><Pencil size={14} /></button><button type="button" className="branch-icon-button branch-icon-button--delete" aria-label={`Delete ${branch.name}`} onClick={() => setPendingDelete(branch.id)}><Trash2 size={14} /></button></>}</div></td>
                </tr>
              ))}
              {filteredBranches.length === 0 && <tr><td className="branch-empty" colSpan={4}>No branches match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="branch-table-footer"><span>Showing <b>{filteredBranches.length}</b> of <b>{branches.length}</b> branches</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>

      {pendingDelete !== null && (
        <div className="branch-modal-backdrop" role="presentation">
          <section className="branch-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-branch-title">
            <span className="branch-confirm-icon"><Trash2 size={20} /></span>
            <h2 id="delete-branch-title">Delete this branch?</h2>
            <p>This branch will be removed from your organization. This action cannot be undone.</p>
            <div className="branch-modal-actions"><button type="button" className="branch-cancel-button" onClick={() => setPendingDelete(null)}>Cancel</button><button type="button" className="branch-delete-confirm" onClick={confirmDelete}>Delete branch</button></div>
          </section>
        </div>
      )}

      {isEditorOpen && createPortal(
        <div className="branch-modal-backdrop branch-modal-backdrop--editor" role="presentation">
          <section className="branch-editor-modal" role="dialog" aria-modal="true" aria-labelledby="branch-editor-title">
            <header><span className="branch-editor-icon"><Building2 size={18} /></span><div><h2 id="branch-editor-title">{editingId !== null ? 'Edit branch' : isOwner ? 'Add branch' : 'Request branch'}</h2><p>{isOwner ? 'Enter the branch details below.' : 'Submit the proposed location for Owner approval.'}</p></div><button type="button" className="branch-modal-close" aria-label="Close dialog" onClick={closeEditor}><X size={18} /></button></header>
            <form onSubmit={saveBranch}>
              <label htmlFor="branch-name">Branch name</label><input id="branch-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Branch West" autoFocus />
              <label htmlFor="branch-location">Location</label><input id="branch-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City or area" />
              {isOwner && <label className="branch-active-toggle"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /><span><Check size={12} /></span><b>Branch is active</b></label>}
              {formError && formError !== 'open' && <p className="branch-form-error" role="alert">{formError}</p>}
              <div className="branch-modal-actions"><button type="button" className="branch-cancel-button" onClick={closeEditor}>Cancel</button><button type="submit" className="branch-save-button">{editingId !== null ? 'Save changes' : isOwner ? 'Add branch' : 'Request approval'}</button></div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default BranchManagement
