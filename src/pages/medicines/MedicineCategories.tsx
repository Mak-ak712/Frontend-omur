import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDownToLine, CalendarClock, CalendarDays, Check, ChevronDown, Clock3, Layers3, Package, Pencil, Plus, Search, SlidersHorizontal, Tags, Trash2, TriangleAlert, X } from 'lucide-react'
import './MedicineCategories.css'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { useAuth } from '../../context/AuthContext.tsx'
import {
  createInventoryBatch,
  deleteInventoryBatch,
  getInventorySnapshot,
  updateInventoryBatch,
} from '../../api/inventory.ts'
import {
  type MedicineCategoryRecord,
  type PharmacyBatch,
} from '../../storage/pharmacyInventory.ts'
import { createMedicineCategory, deleteMedicineCategory, getCatalogSnapshot, updateMedicineCategory } from '../../api/catalog.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { addCalendarDays, dateKeyInTimeZone, formatDateOnly } from '../../utils/dateTime.ts'

type CategoryTab = 'Categories' | 'Batches'
type BatchStatus = 'Good' | 'Expiring soon' | 'Expired'

const dateFromToday = (days: number, timeZone: string) => addCalendarDays(dateKeyInTimeZone(new Date(), timeZone), days)

interface MedicineCategoriesProps {
  onNavigateHome: () => void
  onNavigateReceiving: () => void
  onNavigateExpiry: () => void
}

function getBatchStatus(expiryDate: string, todayKey: string): BatchStatus {
  const expiry = Date.parse(`${expiryDate}T00:00:00Z`)
  const today = Date.parse(`${todayKey}T00:00:00Z`)
  const daysUntilExpiry = Math.ceil((expiry - today) / 86400000)
  if (daysUntilExpiry < 0) return 'Expired'
  if (daysUntilExpiry <= 45) return 'Expiring soon'
  return 'Good'
}

function MedicineCategories({ onNavigateHome, onNavigateReceiving, onNavigateExpiry }: MedicineCategoriesProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const [todayTimestamp] = useState(() => Date.now())
  const todayKey = dateKeyInTimeZone(todayTimestamp, timeZone)
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canManageStock = isOwner || user?.role === 'INVENTORY_STAFF'
  const allBranches = useCompanyBranches()
  const assignedBranch = allBranches.find((item) => item.id === user?.branchId)
  const canViewAllBranches = isOwner || isSharedInventoryStaff
  const branchDirectory = canViewAllBranches ? allBranches : allBranches.filter((item) => item.id === user?.branchId)
  const [activeTab, setActiveTab] = useState<CategoryTab>('Categories')
  const [categories, setCategories] = useState<MedicineCategoryRecord[]>([])
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [query, setQuery] = useState('')
  const [branchFilter, setBranchFilter] = useState(canViewAllBranches ? 'All branches' : assignedBranch?.name ?? '')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ id: number | string; label: string } | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [medicine, setMedicine] = useState('')
  const [batchNumber, setBatchNumber] = useState('')
  const [branch, setBranch] = useState(canViewAllBranches ? branchDirectory[0]?.name ?? '' : assignedBranch?.name ?? '')
  const [manufacturingDate, setManufacturingDate] = useState('')
  const [expiryDate, setExpiryDate] = useState(() => dateFromToday(365, timeZone))
  const [stock, setStock] = useState('')
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getInventorySnapshot(), getCatalogSnapshot()])
      .then(([inventory, catalog]) => {
        if (!active) return
        setBatches(inventory.batches)
        setCategories(catalog.categories.map((category, index) => ({
          id: index + 1,
          name: category.name,
          description: category.description,
        })))
      })
      .catch((error: unknown) => {
        console.error('Could not load medicine categories.', error)
        if (active) setFormError(error instanceof Error ? error.message : 'Could not load medicine categories.')
      })
    return () => {
      active = false
    }
  }, [])

  const visibleBatches = canViewAllBranches ? batches : batches.filter((batch) => batch.branchId === user?.branchId)
  const expiringCount = visibleBatches.filter((batch) => batch.quantity > 0 && getBatchStatus(batch.expiryDate, todayKey) === 'Expiring soon').length
  const expiredCount = visibleBatches.filter((batch) => batch.quantity > 0 && getBatchStatus(batch.expiryDate, todayKey) === 'Expired').length

  const filteredCategories = categories.filter((category) =>
    `${category.name} ${category.description}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const filteredBatches = visibleBatches.filter((batch) => {
    const matchesQuery = `${batch.medicine} ${batch.batchNumber} ${batch.branch}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesBranch = branchFilter === 'All branches' || batch.branch === branchFilter
    const matchesStatus = statusFilter === 'All statuses' || getBatchStatus(batch.expiryDate, todayKey) === statusFilter
    return matchesQuery && matchesBranch && matchesStatus
  })

  const openNewItem = () => {
    setEditingId(null)
    setName('')
    setDescription('')
    setMedicine('')
    setBatchNumber('')
    setBranch(canViewAllBranches ? branchDirectory[0]?.name ?? '' : assignedBranch?.name ?? '')
    setManufacturingDate('')
    setExpiryDate(dateFromToday(365, timeZone))
    setStock('')
    setFormError('')
    setIsEditorOpen(true)
  }

  const openEditCategory = (category: MedicineCategoryRecord) => {
    setEditingId(category.id)
    setName(category.name)
    setDescription(category.description)
    setFormError('')
    setIsEditorOpen(true)
  }

  const openEditBatch = (batch: PharmacyBatch) => {
    setEditingId(batch.id)
    setMedicine(batch.medicine)
    setBatchNumber(batch.batchNumber)
    setBranch(batch.branch)
    setManufacturingDate(batch.manufacturingDate ?? '')
    setExpiryDate(batch.expiryDate)
    setStock(String(batch.quantity))
    setFormError('')
    setIsEditorOpen(true)
  }

  const closeEditor = () => {
    setIsEditorOpen(false)
    setEditingId(null)
    setFormError('')
  }

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (activeTab === 'Categories') {
      if (!name.trim() || !description.trim()) {
        setFormError('Enter both a category name and description.')
        return
      }
      try {
        if (editingId !== null) {
          const existing = categories.find((category) => category.id === editingId)
          if (!existing) throw new Error('This category is no longer available.')
          await updateMedicineCategory(existing.name, { name: name.trim(), description: description.trim() })
          setMessage(`${name.trim()} has been updated.`)
        } else {
          await createMedicineCategory({ name: name.trim(), description: description.trim() })
          setMessage(`${name.trim()} has been added.`)
        }
        const catalog = await getCatalogSnapshot()
        setCategories(catalog.categories.map((category, index) => ({
          id: index + 1,
          name: category.name,
          description: category.description,
        })))
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Could not save this category.')
        return
      }
    } else {
      const stockCount = Number(stock)
      if (!medicine.trim() || !batchNumber.trim() || !manufacturingDate || !expiryDate || stock === '') {
        setFormError('Complete each field before saving.')
        return
      }
      if (manufacturingDate > expiryDate) {
        setFormError('Manufacturing date must not be after the expiry date.')
        return
      }
      if (!Number.isInteger(stockCount) || stockCount < 0) {
        setFormError('Stock must be a whole number greater than or equal to zero.')
        return
      }
      const branchInfo = canViewAllBranches
        ? branchDirectory.find((item) => item.name === branch) ?? branchDirectory[0]
        : assignedBranch
      if (!branchInfo) {
        setFormError('Your account is not assigned to a branch.')
        return
      }
      const updatedBatch: PharmacyBatch = {
        id: typeof editingId === 'string' ? editingId : `${branchInfo.id}-batch-${Date.now()}`,
        branchId: branchInfo.id,
        branch: branchInfo.name,
        medicine: medicine.trim(),
        batchNumber: batchNumber.trim(),
        manufacturingDate,
        expiryDate,
        quantity: stockCount,
      }
      try {
        const batchInput = {
          branchId: updatedBatch.branchId,
          medicine: updatedBatch.medicine,
          batchNumber: updatedBatch.batchNumber,
          manufacturingDate: updatedBatch.manufacturingDate ?? '',
          expiryDate: updatedBatch.expiryDate,
          quantity: updatedBatch.quantity,
        }
        if (editingId !== null) await updateInventoryBatch(updatedBatch.id, batchInput)
        else await createInventoryBatch(batchInput)
        const inventory = await getInventorySnapshot()
        setBatches(inventory.batches)
      } catch (error) {
        console.error('Could not save medicine batch.', error)
        setFormError(error instanceof Error ? error.message : 'Could not save this batch.')
        return
      }
      setMessage(editingId !== null ? `Batch ${updatedBatch.batchNumber} has been updated.` : `Batch ${updatedBatch.batchNumber} has been added.`)
    }
    closeEditor()
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    if (activeTab === 'Categories') {
      const category = categories.find((item) => item.id === Number(pendingDelete.id))
      if (!category) return
      try {
        await deleteMedicineCategory(category.name)
        const catalog = await getCatalogSnapshot()
        setCategories(catalog.categories.map((item, index) => ({
          id: index + 1,
          name: item.name,
          description: item.description,
        })))
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Could not remove this category.')
        setPendingDelete(null)
        return
      }
    } else {
      try {
        await deleteInventoryBatch(String(pendingDelete.id))
        const inventory = await getInventorySnapshot()
        setBatches(inventory.batches)
      } catch (error) {
        console.error('Could not remove medicine batch.', error)
        setFormError(error instanceof Error ? error.message : 'Could not remove this batch.')
        return
      }
    }
    setMessage(`${pendingDelete.label} has been removed.`)
    setFormError('')
    setPendingDelete(null)
  }

  const openDelete = (id: number | string, label: string) => setPendingDelete({ id, label })

  return (
    <section className="medicine-groups-page" aria-labelledby="medicine-groups-title">
      <div className="medicine-groups-heading">
        <div>
          <div className="breadcrumbs"><span>Inventory</span><span>/</span><b>Medicine Categories &amp; Batches</b></div>
          <h1 id="medicine-groups-title">Medicine Categories &amp; Batches</h1>
          <p>{canViewAllBranches ? 'Manage catalog categories and monitor medicine batches across all branches.' : `View shared categories and monitor medicine batches at ${assignedBranch?.name ?? 'your branch'}.`}</p>
        </div>
        <div className="groups-heading-actions">
          <button className="groups-expiry-button" type="button" onClick={onNavigateExpiry}><CalendarClock size={14} /> Expiry management</button>
          {canManageStock && <button className="groups-receive-button" type="button" onClick={onNavigateReceiving}><ArrowDownToLine size={14} /> Receive stock</button>}
          {isOwner && <button className="groups-add-button" type="button" onClick={openNewItem}><Plus size={16} /> Add {activeTab === 'Categories' ? 'category' : 'batch'}</button>}
        </div>
      </div>

      {message && <div className="groups-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <div className="groups-summary">
        <article><span className="groups-summary-icon groups-summary-icon--categories"><Tags size={17} /></span><div><small>Categories</small><strong>{categories.length}</strong></div></article>
        <article><span className="groups-summary-icon groups-summary-icon--batches"><Layers3 size={17} /></span><div><small>{canViewAllBranches ? 'Tracked batches (all branches)' : 'Tracked branch batches'}</small><strong>{visibleBatches.length}</strong></div></article>
        <article><span className="groups-summary-icon groups-summary-icon--expiry"><TriangleAlert size={17} /></span><div><small>Expiring soon</small><strong>{expiringCount}</strong></div></article>
      </div>

      <section className="groups-table-panel" aria-label="Medicine categories and batches">
        <div className="groups-table-toolbar">
          <div className="groups-tabs" role="tablist" aria-label="Catalog management view">
            <button type="button" role="tab" aria-selected={activeTab === 'Categories'} className={activeTab === 'Categories' ? 'groups-tab groups-tab--active' : 'groups-tab'} onClick={() => { setActiveTab('Categories'); setQuery(''); setStatusFilter('All statuses') }}><Tags size={14} /> Categories <span>{categories.length}</span></button>
            <button type="button" role="tab" aria-selected={activeTab === 'Batches'} className={activeTab === 'Batches' ? 'groups-tab groups-tab--active' : 'groups-tab'} onClick={() => { setActiveTab('Batches'); setQuery(''); setStatusFilter('All statuses') }}><Package size={14} /> Batches <span>{batches.length}</span></button>
          </div>
          <div className="groups-controls">
            <label className="groups-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={activeTab === 'Categories' ? 'Search categories' : 'Search batches'} aria-label={`Search ${activeTab.toLowerCase()}`} /></label>
            {activeTab === 'Batches' && (
              <>
                {canViewAllBranches ? <label className="groups-status-filter"><Package size={14} /><select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} aria-label="Filter batches by branch"><option>All branches</option>{branchDirectory.map((item) => <option key={item.id}>{item.name}</option>)}</select><ChevronDown size={13} /></label> : <span className="groups-status-filter"><Package size={14} />{assignedBranch?.name ?? 'Assigned branch'}</span>}
                <label className="groups-status-filter"><SlidersHorizontal size={14} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter batches by expiry status"><option>All statuses</option><option>Good</option><option>Expiring soon</option><option>Expired</option></select><ChevronDown size={13} /></label>
              </>
            )}
          </div>
        </div>

        {activeTab === 'Categories' ? (
          <div className="groups-table-scroll">
            <table className="groups-table">
              <thead><tr><th scope="col">Category</th><th scope="col">Description</th>{isOwner && <th scope="col" className="groups-actions-heading">Actions</th>}</tr></thead>
              <tbody>
                {filteredCategories.map((category) => <tr key={category.id}><td><span className="group-category-name"><span><Tags size={14} /></span><b>{category.name}</b></span></td><td>{category.description}</td>{isOwner && <td><div className="groups-row-actions"><button type="button" className="groups-icon-button groups-icon-button--edit" aria-label={`Edit ${category.name}`} onClick={() => openEditCategory(category)}><Pencil size={14} /></button><button type="button" className="groups-icon-button groups-icon-button--delete" aria-label={`Delete ${category.name}`} onClick={() => openDelete(category.id, category.name)}><Trash2 size={14} /></button></div></td>}</tr>)}
                {filteredCategories.length === 0 && <tr><td className="groups-empty" colSpan={isOwner ? 3 : 2}>No categories match your search.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="groups-table-scroll">
            <table className="groups-table groups-batch-table">
              <thead><tr><th scope="col">Medicine</th><th scope="col">Batch no.</th><th scope="col">Branch</th><th scope="col">Manufactured</th><th scope="col">Expiry date</th><th scope="col">Stock</th><th scope="col">Status</th>{isOwner && <th scope="col" className="groups-actions-heading">Actions</th>}</tr></thead>
              <tbody>
                {filteredBatches.map((batch) => {
                  const status = getBatchStatus(batch.expiryDate, todayKey)
                  return <tr key={batch.id}><td><span className="batch-medicine-name"><span><Package size={14} /></span><b>{batch.medicine}</b></span></td><td><code>{batch.batchNumber}</code></td><td>{batch.branch}</td><td>{batch.manufacturingDate ? <span className="batch-date"><CalendarDays size={13} />{formatDateOnly(batch.manufacturingDate)}</span> : 'Not recorded'}</td><td><span className="batch-date"><CalendarDays size={13} />{formatDateOnly(batch.expiryDate)}</span></td><td>{batch.quantity} units</td><td><span className={`batch-status batch-status--${status === 'Good' ? 'good' : status === 'Expiring soon' ? 'soon' : 'expired'}`}><i />{status}</span></td>{isOwner && <td><div className="groups-row-actions"><button type="button" className="groups-icon-button groups-icon-button--edit" aria-label={`Edit batch ${batch.batchNumber}`} onClick={() => openEditBatch(batch)}><Pencil size={14} /></button><button type="button" className="groups-icon-button groups-icon-button--delete" aria-label={`Delete batch ${batch.batchNumber}`} onClick={() => openDelete(batch.id, `Batch ${batch.batchNumber}`)}><Trash2 size={14} /></button></div></td>}</tr>
                })}
                {filteredBatches.length === 0 && <tr><td className="groups-empty" colSpan={isOwner ? 8 : 7}>No batches match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <footer className="groups-table-footer"><span>Showing <b>{activeTab === 'Categories' ? filteredCategories.length : filteredBatches.length}</b> {activeTab.toLowerCase()}</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>

      {activeTab === 'Batches' && <aside className="expiry-note"><span><Clock3 size={16} /></span><p><b>Expiry monitoring</b><small>{expiringCount} batch{expiringCount === 1 ? '' : 'es'} expiring in the next 45 days, {expiredCount} expired with remaining stock.</small></p></aside>}

      {pendingDelete && <div className="groups-modal-backdrop" role="presentation"><section className="groups-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="groups-delete-title"><span className="groups-confirm-icon"><Trash2 size={20} /></span><h2 id="groups-delete-title">Remove {activeTab === 'Categories' ? 'category' : 'batch'}?</h2><p>{pendingDelete.label} will be removed. This action cannot be undone.</p>{formError && <p className="groups-form-error" role="alert">{formError}</p>}<div className="groups-modal-actions"><button type="button" className="groups-cancel-button" onClick={() => { setPendingDelete(null); setFormError('') }}>Cancel</button><button type="button" className="groups-delete-button" onClick={confirmDelete}>Remove</button></div></section></div>}

      {isEditorOpen && <div className="groups-modal-backdrop" role="presentation"><section className="groups-editor-modal" role="dialog" aria-modal="true" aria-labelledby="groups-editor-title"><header><span className="groups-editor-icon">{activeTab === 'Categories' ? <Tags size={18} /> : <Package size={18} />}</span><div><h2 id="groups-editor-title">{editingId !== null ? `Edit ${activeTab === 'Categories' ? 'category' : 'batch'}` : `Add ${activeTab === 'Categories' ? 'category' : 'batch'}`}</h2><p>Update your medicine catalog records.</p></div><button type="button" className="groups-modal-close" aria-label="Close dialog" onClick={closeEditor}><X size={18} /></button></header>
        <form onSubmit={saveItem}>
          {activeTab === 'Categories' ? (
            <>
              <label htmlFor="group-name">Category name</label><input id="group-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Allergy relief" autoFocus />
              <label htmlFor="group-description">Description</label><textarea id="group-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What medicines belong in this category?" />
            </>
          ) : (
            <>
              <label htmlFor="batch-branch">Branch</label><select id="batch-branch" value={branch} onChange={(event) => setBranch(event.target.value)} disabled={editingId !== null}>{branchDirectory.map((item) => <option key={item.id}>{item.name}</option>)}</select>
              <label htmlFor="batch-medicine">Medicine name</label><input id="batch-medicine" value={medicine} onChange={(event) => setMedicine(event.target.value)} placeholder="Medicine from your catalog" autoFocus />
              <label htmlFor="batch-number">Batch number</label><input id="batch-number" value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)} placeholder="e.g. B004" />
              <div className="groups-batch-fields"><div><label htmlFor="batch-manufacturing">Manufacturing date</label><input id="batch-manufacturing" type="date" value={manufacturingDate} max={expiryDate} onChange={(event) => setManufacturingDate(event.target.value)} /></div><div><label htmlFor="batch-expiry">Expiry date</label><input id="batch-expiry" type="date" value={expiryDate} min={manufacturingDate} onChange={(event) => setExpiryDate(event.target.value)} /></div><div><label htmlFor="batch-stock">Stock units</label><input id="batch-stock" type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} placeholder="0" /></div></div>
            </>
          )}
          {formError && <p className="groups-form-error" role="alert">{formError}</p>}
          <div className="groups-modal-actions"><button type="button" className="groups-cancel-button" onClick={closeEditor}>Cancel</button><button type="submit" className="groups-save-button"><Check size={14} />{editingId !== null ? 'Save changes' : `Add ${activeTab === 'Categories' ? 'category' : 'batch'}`}</button></div>
        </form>
      </section></div>}
    </section>
  )
}

export default MedicineCategories
