import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Building2, Check, ChevronDown, CircleCheck, CircleX, Mail, MapPin, Pencil, Phone, Plus, Search, ShoppingCart, SlidersHorizontal, Trash2, Truck, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { createSupplier, deleteSupplier, listSuppliers, updateSupplier, type ApiSupplier } from '../../api/procurement.ts'
import './SupplierManagement.css'
import '../ManagementModals.css'

interface Supplier {
  id: string
  name: string
  contact: string
  email: string
  location: string
  status: 'Active' | 'Inactive'
}

interface SupplierManagementProps {
  onNavigateHome: () => void
  onNavigatePurchases: () => void
  dialogOnly?: boolean
  onClose?: () => void
  onSuppliersChanged?: (suppliers: ApiSupplier[]) => void
}

function SupplierManagement({ onNavigateHome, onNavigatePurchases, dialogOnly = false, onClose, onSuppliersChanged }: SupplierManagementProps) {
  const { user } = useAuth()
  const isOwner = user?.role === 'OWNER'
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(dialogOnly)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<Supplier['status']>('Active')
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    listSuppliers()
      .then((records: ApiSupplier[]) => {
        if (active) setSuppliers(records)
      })
      .catch((error: unknown) => {
        if (active) setFormError(error instanceof Error ? error.message : 'Could not load suppliers.')
      })
    return () => { active = false }
  }, [])

  const visibleSuppliers = isOwner ? suppliers : suppliers.filter((supplier) => supplier.status === 'Active')
  const activeCount = visibleSuppliers.filter((supplier) => supplier.status === 'Active').length
  const inactiveCount = visibleSuppliers.length - activeCount
  const filteredSuppliers = visibleSuppliers.filter((supplier) => {
    const matchesQuery = `${supplier.name} ${supplier.contact} ${supplier.email} ${supplier.location}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesStatus = statusFilter === 'All statuses' || supplier.status === statusFilter
    return matchesQuery && matchesStatus
  })

  const openNewSupplier = () => {
    setEditingId(null)
    setName('')
    setContact('')
    setEmail('')
    setLocation('')
    setStatus('Active')
    setFormError('')
    setIsEditorOpen(true)
  }

  const openEditSupplier = (supplier: Supplier) => {
    setEditingId(supplier.id)
    setName(supplier.name)
    setContact(supplier.contact)
    setEmail(supplier.email)
    setLocation(supplier.location)
    setStatus(supplier.status)
    setFormError('')
    setIsEditorOpen(true)
  }

  const closeEditor = () => {
    setIsEditorOpen(false)
    setEditingId(null)
    setFormError('')
    onClose?.()
  }

  const saveSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !contact.trim() || !email.trim() || !location.trim()) {
      setFormError('Complete each supplier field before saving.')
      return
    }
    try {
      if (editingId !== null) {
        await updateSupplier(editingId, { name: name.trim(), contact: contact.trim(), email: email.trim(), location: location.trim(), status })
        setMessage(`${name.trim()} has been updated.`)
      } else {
        await createSupplier({ name: name.trim(), contact: contact.trim(), email: email.trim(), location: location.trim(), status })
        setMessage(`${name.trim()} has been added.`)
        setQuery('')
        setStatusFilter('All statuses')
      }
      const refreshedSuppliers = await listSuppliers()
      setSuppliers(refreshedSuppliers)
      onSuppliersChanged?.(refreshedSuppliers)
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Could not save this supplier.')
      return
    }
    closeEditor()
  }

  const confirmDelete = async () => {
    if (pendingDelete === null) return
    const supplier = suppliers.find((item) => item.id === pendingDelete)
    try {
      await deleteSupplier(pendingDelete)
      setSuppliers(await listSuppliers())
      setMessage(supplier ? `${supplier.name} has been removed.` : 'Supplier removed.')
    } catch (deleteError) {
      setFormError(deleteError instanceof Error ? deleteError.message : 'Could not remove this supplier.')
      setPendingDelete(null)
      return
    }
    setPendingDelete(null)
  }

  return (
    <section className={`supplier-page${dialogOnly ? ' supplier-page--dialog-only' : ''}`} aria-labelledby="supplier-page-title">
      <div className="supplier-heading-row">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Supplier Management</b></div>
          <h1 id="supplier-page-title">Supplier Management</h1>
          <p>{isOwner ? 'Manage your supplier contacts and purchasing relationships.' : 'View and work with approved suppliers for branch purchasing.'}</p>
        </div>
        <div className="supplier-heading-actions"><button className="supplier-purchases-button" type="button" onClick={onNavigatePurchases}><ShoppingCart size={14} /> View purchases</button>{isOwner && <button className="supplier-add-button" type="button" onClick={openNewSupplier}><Plus size={16} /> Add supplier</button>}</div>
      </div>

      {message && <div className="supplier-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="supplier-summary" aria-label="Supplier summary">
        <article><span className="supplier-summary-icon supplier-summary-icon--all"><Truck size={17} /></span><div><small>{isOwner ? 'Total suppliers' : 'Approved suppliers'}</small><strong>{visibleSuppliers.length}</strong></div><span className="supplier-summary-note">In your directory</span></article>
        <article><span className="supplier-summary-icon supplier-summary-icon--active"><CircleCheck size={17} /></span><div><small>Active</small><strong>{activeCount}</strong></div><span className="supplier-summary-note">Ready to order</span></article>
        <article><span className="supplier-summary-icon supplier-summary-icon--inactive"><CircleX size={17} /></span><div><small>Inactive</small><strong>{inactiveCount}</strong></div><span className="supplier-summary-note">Not available</span></article>
      </section>

      <section className="supplier-table-panel" aria-label="Supplier directory">
        <div className="supplier-table-heading"><div><h2>{isOwner ? 'All suppliers' : 'Approved suppliers'}</h2><p>{filteredSuppliers.length} of {visibleSuppliers.length} suppliers</p></div><div className="supplier-controls">
          <label className="supplier-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search suppliers" aria-label="Search suppliers" /></label>
          <label className="supplier-filter"><SlidersHorizontal size={14} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter suppliers by status"><option>All statuses</option><option>Active</option><option>Inactive</option></select><ChevronDown size={13} /></label>
        </div></div>

        <div className="supplier-table-scroll"><table className="supplier-table"><thead><tr><th scope="col">Supplier</th><th scope="col">Contact</th><th scope="col">Email</th><th scope="col">Location</th><th scope="col">Status</th><th scope="col" className="supplier-actions-heading">Actions</th></tr></thead><tbody>
          {filteredSuppliers.map((supplier) => <tr key={supplier.id}><td><span className="supplier-name-cell"><span className="supplier-avatar">{supplier.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').replace('.', '').toUpperCase()}</span><span><b>{supplier.name}</b><small>Supplier ID {String(supplier.id).padStart(3, '0')}</small></span></span></td><td><span className="supplier-contact"><Phone size={13} />{supplier.contact}</span></td><td><a className="supplier-email" href={`mailto:${supplier.email}`}><Mail size={13} />{supplier.email}</a></td><td><span className="supplier-location"><MapPin size={13} />{supplier.location}</span></td><td><span className={`supplier-status${supplier.status === 'Active' ? ' supplier-status--active' : ' supplier-status--inactive'}`}><i />{supplier.status}</span></td><td><div className="supplier-row-actions">{isOwner && <><button type="button" className="supplier-icon-button supplier-icon-button--edit" aria-label={`Edit ${supplier.name}`} onClick={() => openEditSupplier(supplier)}><Pencil size={14} /></button><button type="button" className="supplier-icon-button supplier-icon-button--delete" aria-label={`Delete ${supplier.name}`} onClick={() => setPendingDelete(supplier.id)}><Trash2 size={14} /></button></>}</div></td></tr>)}
          {filteredSuppliers.length === 0 && <tr><td className="supplier-empty" colSpan={6}>No suppliers match your search.</td></tr>}
        </tbody></table></div>
        <footer className="supplier-table-footer"><span>Showing <b>{filteredSuppliers.length}</b> of <b>{visibleSuppliers.length}</b> suppliers</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>

      {pendingDelete !== null && <div className="supplier-modal-backdrop" role="presentation"><section className="supplier-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="supplier-delete-title"><span className="supplier-confirm-icon"><Trash2 size={20} /></span><h2 id="supplier-delete-title">Remove supplier?</h2><p>This supplier will be removed from your directory. This action cannot be undone.</p><div className="supplier-modal-actions"><button type="button" className="supplier-cancel-button" onClick={() => setPendingDelete(null)}>Cancel</button><button type="button" className="supplier-delete-confirm" onClick={confirmDelete}>Remove supplier</button></div></section></div>}

      {isEditorOpen && createPortal(<div className="supplier-modal-backdrop" role="presentation"><section className="supplier-editor-modal" role="dialog" aria-modal="true" aria-labelledby="supplier-editor-title"><header><span className="supplier-editor-icon"><Building2 size={18} /></span><div><h2 id="supplier-editor-title">{editingId !== null ? 'Edit supplier' : 'Add supplier'}</h2><p>Enter supplier contact and location details.</p></div><button type="button" className="supplier-modal-close" aria-label="Close dialog" onClick={closeEditor}><X size={18} /></button></header>
        <form onSubmit={saveSupplier}>
          <label htmlFor="supplier-name">Supplier name</label><input id="supplier-name" list="supplier-name-options" value={name} onChange={(event) => setName(event.target.value)} placeholder="Select or enter a supplier" autoFocus />
          <datalist id="supplier-name-options">{[...new Set(suppliers.map((supplier) => supplier.name))].map((supplierName) => <option key={supplierName} value={supplierName} />)}</datalist>
          <div className="supplier-form-grid"><div><label htmlFor="supplier-contact">Contact number</label><input id="supplier-contact" type="tel" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="+251 9XX XXX XXX" /></div><div><label htmlFor="supplier-email">Email address</label><input id="supplier-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="orders@supplier.com" /></div></div>
          <div className="supplier-form-grid"><div><label htmlFor="supplier-location">Location</label><input id="supplier-location" list="supplier-location-options" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Select or enter a location" /><datalist id="supplier-location-options">{[...new Set(suppliers.map((supplier) => supplier.location))].map((supplierLocation) => <option key={supplierLocation} value={supplierLocation} />)}</datalist></div><div><label htmlFor="supplier-status">Status</label><select id="supplier-status" value={status} onChange={(event) => setStatus(event.target.value as Supplier['status'])}><option>Active</option><option>Inactive</option></select></div></div>
          {formError && <p className="supplier-form-error" role="alert">{formError}</p>}
          <div className="supplier-modal-actions"><button type="button" className="supplier-cancel-button" onClick={closeEditor}>Cancel</button><button type="submit" className="supplier-save-button"><Check size={14} />{editingId !== null ? 'Save changes' : 'Add supplier'}</button></div>
        </form>
      </section></div>, document.body)}
    </section>
  )
}

export default SupplierManagement
