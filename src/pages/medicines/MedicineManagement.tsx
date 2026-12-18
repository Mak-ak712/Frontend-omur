import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Boxes, Check, ChevronDown, CircleAlert, CircleCheck, Eye, Package, Pencil, Pill, Plus, Search, SlidersHorizontal, Trash2, TriangleAlert, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { hasPermission } from '../../config/permissions.ts'
import { getInventorySnapshot } from '../../api/inventory.ts'
import { createApproval } from '../../api/workflow.ts'
import type { CatalogMedicineRecord, PharmacyBatch } from '../../storage/pharmacyInventory.ts'
import { createCatalogMedicine, deleteCatalogMedicine, getCatalogSnapshot, updateCatalogMedicine } from '../../api/catalog.ts'
import { formatETB } from '../../utils/currency.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone } from '../../utils/dateTime.ts'
import MedicineImage from '../../components/MedicineImage.tsx'
import { uploadMedicineImage } from '../../api/catalog.ts'
import './MedicineManagement.css'
import '../ManagementModals.css'

type MedicineItem = CatalogMedicineRecord & { apiId?: string }

type StockFilter = 'All stock' | 'In stock' | 'Low stock' | 'Out of stock'

const starterMedicineNameSuggestions = [
  'Aspirin 300mg Tablets',
  'Azithromycin 500mg Tablets',
  'Amlodipine 5mg Tablets',
  'Cetirizine 10mg Tablets',
  'Clotrimazole 1% Cream',
  'Diclofenac 50mg Tablets',
  'Loperamide 2mg Capsules',
  'Metformin 500mg Tablets',
  'Multivitamin Tablets',
  'Omeprazole 20mg Capsules',
  'Oral Rehydration Salts Sachets',
  'Vitamin D3 1000 IU Tablets',
] as const

interface MedicineManagementProps {
  onNavigateHome: () => void
  dashboardDialog?: boolean
  onClose?: () => void
}

function getStockStatus(medicine: MedicineItem): StockFilter {
  if (medicine.stock === 0) return 'Out of stock'
  if (medicine.stock <= medicine.reorderAt) return 'Low stock'
  return 'In stock'
}

function MedicineManagement({ onNavigateHome, dashboardDialog = false, onClose }: MedicineManagementProps) {
  const { user, branchName } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const isSharedInventoryStaff = user?.role === 'INVENTORY_STAFF'
  const canRequestMedicine = user !== null && hasPermission(user.role, 'medicines:request')
  const canManageClinicalInfo = user !== null && hasPermission(user.role, 'medicines:clinical-info:manage')
  const [medicines, setMedicines] = useState<MedicineItem[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [isCatalogLoading, setIsCatalogLoading] = useState(true)
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [todayTimestamp] = useState(() => Date.now())
  const todayIso = dateKeyInTimeZone(todayTimestamp, timeZone)
  const [selectedMedicine, setSelectedMedicine] = useState<MedicineItem | null>(null)
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [stockFilter, setStockFilter] = useState<StockFilter>('All stock')
  const [isEditorOpen, setIsEditorOpen] = useState(dashboardDialog)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('')
  const [reorderAt, setReorderAt] = useState('50')
  const [dosageInstructions, setDosageInstructions] = useState('')
  const [usageInstructions, setUsageInstructions] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [imagePreview, setImagePreview] = useState('')
  const [imagePreviewError, setImagePreviewError] = useState('')
  const [uploadedImage, setUploadedImage] = useState<{ mimeType: string; data: string } | null>(null)
  const [clinicalEditMode, setClinicalEditMode] = useState(false)
  const [clinicalError, setClinicalError] = useState('')
  const [clinicalMessage, setClinicalMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getInventorySnapshot(), getCatalogSnapshot()])
      .then(([inventory, catalog]) => {
        if (!active) return
        setBatches(inventory.batches)
        const categoryNames = catalog.categories.map((item) => item.name)
        setCategories(categoryNames)
        setCategory((current) => categoryNames.includes(current) ? current : categoryNames[0] ?? '')
        setMedicines(catalog.medicines.map((medicine, index) => {
          const stock = inventory.batches
            .filter((batch) => batch.medicine === medicine.name)
            .reduce((sum, batch) => sum + batch.quantity, 0)
          return {
            id: index + 1,
            apiId: medicine.id,
            name: medicine.name,
            category: medicine.category,
            price: medicine.price,
            stock,
            reorderAt: medicine.reorderAt,
            dosageInstructions: medicine.dosageInstructions,
            usageInstructions: medicine.usageInstructions,
            imageUrl: medicine.imageUrl,
          }
        }))
      })
      .catch((error: unknown) => {
        console.error('Could not load medicine catalog.', error)
        if (active) setFormError(error instanceof Error ? error.message : 'Could not load medicine catalog.')
      })
      .finally(() => {
        if (active) setIsCatalogLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const lowStockCount = medicines.filter((medicine) => getStockStatus(medicine) === 'Low stock').length
  const outOfStockCount = medicines.filter((medicine) => getStockStatus(medicine) === 'Out of stock').length
  const filteredMedicines = medicines.filter((medicine) => {
    const matchesQuery = `${medicine.name} ${medicine.category}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesCategory = categoryFilter === 'All categories' || medicine.category === categoryFilter
    const matchesStock = stockFilter === 'All stock' || getStockStatus(medicine) === stockFilter
    return matchesQuery && matchesCategory && matchesStock
  })
  const medicineNameSuggestions = Array.from(new Map(
    [...starterMedicineNameSuggestions, ...medicines.map((medicine) => medicine.name)]
      .map((medicineName) => [medicineName.toLowerCase(), medicineName]),
  ).values()).sort((left, right) => left.localeCompare(right))
  const lowStockMedicines = medicines.filter((medicine) => getStockStatus(medicine) === 'Low stock')

  const resetEditor = () => {
    setIsEditorOpen(false)
    setEditingId(null)
    setFormError('')
    setUploadedImage(null)
    setImagePreviewError('')
    onClose?.()
  }

  const openNewMedicine = () => {
    if (!isOwner && !canRequestMedicine) return
    setEditingId(null)
    setName('')
    setCategory(categories[0] ?? '')
    setPrice('')
    setStock('')
    setReorderAt('50')
    setDosageInstructions('')
    setUsageInstructions('')
    setImageUrl('')
    setImagePreview('')
    setUploadedImage(null)
    setImagePreviewError('')
    setFormError('')
    setIsEditorOpen(true)
  }

  const openEditMedicine = (medicine: MedicineItem) => {
    setEditingId(medicine.id)
    setName(medicine.name)
    setCategory(medicine.category)
    setPrice(String(medicine.price))
    setStock(String(medicine.stock))
    setReorderAt(String(medicine.reorderAt))
    setImageUrl(medicine.imageUrl ?? '')
    setImagePreview(medicine.imageUrl ?? '')
    setUploadedImage(null)
    setImagePreviewError('')
    setFormError('')
    setIsEditorOpen(true)
  }

  const openMedicineDetails = (medicine: MedicineItem) => {
    setSelectedMedicine(medicine)
    setDosageInstructions(medicine.dosageInstructions ?? '')
    setUsageInstructions(medicine.usageInstructions ?? '')
    setClinicalEditMode(false)
    setClinicalError('')
    setClinicalMessage('')
  }

  const selectMedicineImage = (file: File | undefined) => {
    if (!file) return
    const extensionMime = file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : file.name.toLowerCase().endsWith('.webp')
        ? 'image/webp'
        : file.name.toLowerCase().endsWith('.jpg') || file.name.toLowerCase().endsWith('.jpeg')
          ? 'image/jpeg'
          : ''
    const mimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ? file.type : extensionMime
    if (!mimeType || file.size > 650_000) {
      setFormError('Choose a JPG, JPEG, PNG, or WEBP image under 650 KB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setFormError('The selected image could not be read.')
        return
      }
      const base64 = reader.result.split(',')[1]
      if (!base64) {
        setFormError('The selected image could not be read.')
        return
      }
      setUploadedImage({ mimeType, data: base64 })
      setImageUrl('')
      setImagePreview(reader.result)
      setImagePreviewError('')
      setFormError('')
    }
    reader.onerror = () => setFormError('The selected image could not be read.')
    reader.readAsDataURL(file)
  }

  const changeImageUrl = (value: string) => {
    setImageUrl(value)
    setUploadedImage(null)
    setImagePreview(value.trim())
    setImagePreviewError('')
    setFormError('')
  }

  const saveClinicalInfo = async () => {
    if (!canManageClinicalInfo || !selectedMedicine) return
    if (!selectedMedicine.apiId) {
      setClinicalError('This medicine is no longer in the catalog. Refresh the catalog and try again.')
      return
    }
    try {
      await updateCatalogMedicine(selectedMedicine.apiId, {
        name: selectedMedicine.name,
        category: selectedMedicine.category,
        price: selectedMedicine.price,
        reorderAt: selectedMedicine.reorderAt,
        dosageInstructions: dosageInstructions.trim(),
        usageInstructions: usageInstructions.trim(),
      })
      const updatedMedicine = {
        ...selectedMedicine,
        dosageInstructions: dosageInstructions.trim(),
        usageInstructions: usageInstructions.trim(),
      }
      setMedicines((current) => current.map((medicine) => medicine.id === updatedMedicine.id ? updatedMedicine : medicine))
      setSelectedMedicine(updatedMedicine)
      setClinicalEditMode(false)
      setClinicalError('')
      setClinicalMessage('Verified directions saved.')
    } catch (error) {
      setClinicalError(error instanceof Error ? error.message : 'Could not save verified directions.')
    }
  }

  const saveMedicine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isOwner && !canRequestMedicine) return
    if (!category || !categories.includes(category)) {
      setFormError(isCatalogLoading ? 'Wait for medicine categories to load.' : 'Select a medicine category.')
      return
    }
    if (!isOwner) {
      if (!name.trim()) {
        setFormError('Enter the medicine name to submit a request.')
        return
      }
      if (medicines.some((medicine) => medicine.name.toLowerCase() === name.trim().toLowerCase())) {
        setFormError('This medicine is already in the catalog.')
        return
      }
      try {
        await createApproval({
          type: 'medicine-create',
          title: `New medicine request: ${name.trim()}`,
          description: `${name.trim()} · ${category}`,
          payload: { name: name.trim(), category },
        })
        setMessage(`${name.trim()} has been sent to the Owner for catalog approval.`)
        resetEditor()
      } catch (requestError) {
        setFormError(requestError instanceof Error ? requestError.message : 'Could not submit this medicine request.')
      }
      return
    }
    const parsedPrice = Number(price)
    const parsedStock = Number(stock)
    const parsedReorderAt = Number(reorderAt)

    if (!name.trim() || price === '' || stock === '' || reorderAt === '') {
      setFormError('Complete each field before saving.')
      return
    }
    if (editingId === null && medicines.some((medicine) => medicine.name.toLowerCase() === name.trim().toLowerCase())) {
      setFormError('This medicine is already in the catalog. Edit the existing item instead.')
      return
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || !Number.isInteger(parsedStock) || parsedStock < 0 || !Number.isInteger(parsedReorderAt) || parsedReorderAt < 0) {
      setFormError('Price must be positive, and stock values must be whole numbers.')
      return
    }
    const enteredImageUrl = imageUrl.trim()
    if (enteredImageUrl) {
      try {
        const parsedUrl = new URL(enteredImageUrl)
        if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
          throw new Error('Unsupported image URL.')
        }
      } catch {
        setFormError('Enter a valid HTTP or HTTPS image URL.')
        return
      }
    }

    try {
      const existingMedicine = medicines.find((medicine) => medicine.id === editingId)
      const savedImageUrl = uploadedImage
        ? await uploadMedicineImage(uploadedImage)
        : enteredImageUrl || null
      if (editingId !== null) {
        if (!existingMedicine?.apiId) throw new Error('This medicine is no longer in the catalog.')
        await updateCatalogMedicine(existingMedicine.apiId, {
          name: name.trim(),
          category,
          price: parsedPrice,
          reorderAt: parsedReorderAt,
          dosageInstructions: existingMedicine.dosageInstructions,
          usageInstructions: existingMedicine.usageInstructions,
          imageUrl: savedImageUrl,
        })
        setMessage(`${name.trim()} has been updated.`)
      } else {
        await createCatalogMedicine({
          name: name.trim(),
          category,
          price: parsedPrice,
          reorderAt: parsedReorderAt,
          imageUrl: savedImageUrl,
        })
        setQuery('')
        setCategoryFilter('All categories')
        setStockFilter('All stock')
        setMessage(`${name.trim()} has been added to the catalog.`)
      }
      const [inventory, catalog] = await Promise.all([getInventorySnapshot(), getCatalogSnapshot()])
      setBatches(inventory.batches)
      setMedicines(catalog.medicines.map((medicine, index) => ({
        id: index + 1,
        apiId: medicine.id,
        name: medicine.name,
        category: medicine.category,
        price: medicine.price,
        stock: inventory.batches.filter((batch) => batch.medicine === medicine.name).reduce((sum, batch) => sum + batch.quantity, 0),
        reorderAt: medicine.reorderAt,
        dosageInstructions: medicine.dosageInstructions,
        usageInstructions: medicine.usageInstructions,
        imageUrl: medicine.imageUrl,
      })))
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Could not save this medicine.')
      return
    }
    resetEditor()
  }

  const confirmDelete = async () => {
    if (!isOwner) return
    const medicine = medicines.find((item) => item.id === pendingDelete)
    if (!medicine?.apiId) return
    try {
      await deleteCatalogMedicine(medicine.apiId)
      setMedicines((current) => current.filter((item) => item.id !== pendingDelete))
      setMessage(`${medicine.name} has been removed from the catalog.`)
    } catch (deleteError) {
      setFormError(deleteError instanceof Error ? deleteError.message : 'Could not remove this medicine.')
    }
    setPendingDelete(null)
  }

  return (
    <section className={`medicine-page${dashboardDialog ? ' medicine-page--dialog-only' : ''}${isSharedInventoryStaff ? ' medicine-page--inventory-staff' : ''}`} aria-labelledby="medicine-page-title">
      <div className="medicine-heading-row">
        <div>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Medicine Management</b></div>
          <h1 id="medicine-page-title">Medicine Management</h1>
          <p>{isOwner ? 'Manage your medicine catalog, pricing, and stock levels. Pharmacists verify and maintain clinical directions.' : canRequestMedicine ? 'View the shared medicine catalog and request new medicines for Owner approval.' : canManageClinicalInfo ? 'Review and maintain medicine directions using approved product information.' : 'View the shared medicine catalog and availability for your branch.'}</p>
        </div>
        {(isOwner || canRequestMedicine) && <button className="medicine-add-button" type="button" onClick={openNewMedicine}><Plus size={16} /> {isOwner ? 'Add medicine' : 'Request medicine'}</button>}
      </div>

      {message && <div className="medicine-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="medicine-summary" aria-label="Catalog summary">
        <article><span className="medicine-summary-icon medicine-summary-icon--catalog"><Boxes size={17} /></span><div><small>Catalog items</small><strong>{medicines.length}</strong></div></article>
        {isOwner && <><button type="button" className={`medicine-summary-card${stockFilter === 'Low stock' ? ' medicine-summary-card--selected' : ''}`} onClick={() => setStockFilter(stockFilter === 'Low stock' ? 'All stock' : 'Low stock')}><span className="medicine-summary-icon medicine-summary-icon--low"><TriangleAlert size={17} /></span><div><small>Low stock</small><strong>{lowStockCount}</strong></div><span className="medicine-summary-action">View items</span></button>
        <button type="button" className={`medicine-summary-card${stockFilter === 'Out of stock' ? ' medicine-summary-card--selected' : ''}`} onClick={() => setStockFilter(stockFilter === 'Out of stock' ? 'All stock' : 'Out of stock')}><span className="medicine-summary-icon medicine-summary-icon--empty"><CircleAlert size={17} /></span><div><small>Out of stock</small><strong>{outOfStockCount}</strong></div><span className="medicine-summary-action">View items</span></button></>}
      </section>

      <div className="medicine-workspace">
        <section className="medicine-table-panel" aria-label="Medicine catalog">
          <div className="medicine-table-heading">
            <div><h2>Medicine catalog</h2><p>{filteredMedicines.length} items shown</p></div>
            <div className="medicine-controls">
              <label className="medicine-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search medicine" aria-label="Search medicines" /></label>
              <label className="medicine-select"><SlidersHorizontal size={14} /><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category"><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={13} /></label>
              {isOwner && <label className="medicine-select medicine-stock-select"><select value={stockFilter} onChange={(event) => setStockFilter(event.target.value as StockFilter)} aria-label="Filter by stock status"><option>All stock</option><option>In stock</option><option>Low stock</option><option>Out of stock</option></select><ChevronDown size={13} /></label>}
            </div>
          </div>

          <div className="medicine-table-scroll">
            <table className="medicine-table">
              <thead><tr><th scope="col">Medicine</th><th scope="col">Category</th><th scope="col">Unit price</th>{isOwner ? <><th scope="col">Stock</th><th scope="col">Status</th><th scope="col" className="medicine-actions-heading">Actions</th></> : <th scope="col" className="medicine-actions-heading">Details</th>}</tr></thead>
              <tbody>
                {filteredMedicines.map((medicine) => {
                  const status = getStockStatus(medicine)
                  return (
                    <tr key={medicine.id}>
                      <td><span className="medicine-name-cell"><span className="medicine-row-icon medicine-row-image"><MedicineImage src={medicine.imageUrl} alt={medicine.name} /></span><span><b>{medicine.name}</b><small>MED-{String(medicine.id).padStart(3, '0')}</small></span></span></td>
                      <td><span className="medicine-category">{medicine.category}</span></td>
                      <td className="medicine-price">{formatETB(medicine.price)}</td>
                      {isOwner ? <><td><span className={`medicine-stock${status === 'Out of stock' ? ' medicine-stock--empty' : status === 'Low stock' ? ' medicine-stock--low' : ''}`}>{medicine.stock} <small>units</small></span></td>
                      <td><span className={`medicine-status medicine-status--${status === 'In stock' ? 'available' : status === 'Low stock' ? 'low' : 'empty'}`}><i />{status}</span></td>
                      <td><div className="medicine-row-actions"><button type="button" className="medicine-icon-button medicine-icon-button--view" aria-label={`View ${medicine.name} directions`} onClick={() => openMedicineDetails(medicine)}><Eye size={14} /></button><button type="button" className="medicine-icon-button medicine-icon-button--edit" aria-label={`Edit ${medicine.name}`} onClick={() => openEditMedicine(medicine)}><Pencil size={14} /></button><button type="button" className="medicine-icon-button medicine-icon-button--delete" aria-label={`Delete ${medicine.name}`} onClick={() => setPendingDelete(medicine.id)}><Trash2 size={14} /></button></div></td></> : <td className="medicine-details-cell"><button type="button" onClick={() => openMedicineDetails(medicine)}><Eye size={13} /> View details</button></td>}
                    </tr>
                  )
                })}
                {filteredMedicines.length === 0 && <tr><td className="medicine-empty" colSpan={isOwner ? 6 : 4}>No medicines match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="medicine-table-footer"><span>Showing <b>{filteredMedicines.length}</b> of <b>{medicines.length}</b> medicines</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
        </section>

        {isOwner ? <aside className="medicine-side-panel" aria-label="Stock watch">
          <div className="medicine-side-heading"><span><Boxes size={16} /></span><div><h2>Stock watch</h2><p>Items to review</p></div></div>
          <div className="medicine-box-art" aria-hidden="true"><div className="medicine-box"><div className="medicine-box__cross"><i /><i /></div><b>MEDI<span>CARE</span></b><small>PHARMACEUTICALS</small><i className="medicine-box__stripe" /></div><div className="medicine-bottle"><i /><b>Rx</b><span /></div></div>
          {lowStockMedicines.length > 0 ? (
            <div className="stock-watch-list"><p className="stock-watch-label">LOW QUANTITY</p>{lowStockMedicines.map((medicine) => <button key={medicine.id} type="button" onClick={() => { setStockFilter('Low stock'); setQuery(medicine.name) }}><span><TriangleAlert size={14} />{medicine.name}</span><b>{medicine.stock} left</b></button>)}</div>
          ) : <p className="stock-watch-clear"><CircleCheck size={15} /> All items are above reorder level.</p>}
          <div className="medicine-side-note"><Package size={15} /><span>Stock counts update as sales are recorded.</span></div>
        </aside> : canRequestMedicine ? <aside className="medicine-side-panel" aria-label="Medicine request information"><div className="medicine-side-heading"><span><Pill size={16} /></span><div><h2>Need a medicine?</h2><p>Request Owner approval</p></div></div><p>Use “Request medicine” to submit a new catalog item. The central catalog is updated after approval.</p></aside> : isSharedInventoryStaff ? null : <aside className="medicine-side-panel" aria-label="Medicine use information"><div className="medicine-side-heading"><span><Pill size={16} /></span><div><h2>Medicine safety</h2><p>Use verified directions</p></div></div><p>Follow the prescriber’s directions and your pharmacy’s approved product information. This catalog does not provide dosing advice.</p></aside>}
      </div>

      {pendingDelete !== null && (
        <div className="medicine-modal-backdrop" role="presentation">
          <section className="medicine-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-medicine-title">
            <span className="medicine-confirm-icon"><Trash2 size={20} /></span><h2 id="delete-medicine-title">Remove medicine?</h2><p>This item will be removed from the catalog. This action cannot be undone.</p>
            <div className="medicine-modal-actions"><button type="button" className="medicine-cancel-button" onClick={() => setPendingDelete(null)}>Cancel</button><button type="button" className="medicine-delete-confirm" onClick={confirmDelete}>Remove item</button></div>
          </section>
        </div>
      )}

      {selectedMedicine && (
        <div className="medicine-modal-backdrop" role="presentation">
          <section className="medicine-confirm-modal medicine-details-modal" role="dialog" aria-modal="true" aria-labelledby="medicine-details-title">
            <div className="medicine-detail-image"><MedicineImage src={selectedMedicine.imageUrl} alt={selectedMedicine.name} /></div>
            <h2 id="medicine-details-title">{selectedMedicine.name}</h2>
            <p>{isOwner
              ? `${selectedMedicine.category} · Central catalog information`
              : `${selectedMedicine.category} · ${batches
                .filter((batch) => (isSharedInventoryStaff || batch.branchId === user?.branchId) && batch.medicine === selectedMedicine.name && batch.expiryDate >= todayIso)
                .reduce((sum, batch) => sum + batch.quantity, 0)} unexpired units available at ${isSharedInventoryStaff ? 'all branches' : branchName ?? 'your branch'}`}</p>
            <dl>
              <div><dt>Dosage information</dt><dd>{clinicalEditMode && canManageClinicalInfo ? <textarea aria-label="Dosage information" rows={3} maxLength={1000} value={dosageInstructions} onChange={(event) => setDosageInstructions(event.target.value)} placeholder="Enter verified directions from the approved product information." /> : selectedMedicine.dosageInstructions || 'No approved dosage information recorded. Refer to the product label and original prescription.'}</dd></div>
              <div><dt>Usage instructions</dt><dd>{clinicalEditMode && canManageClinicalInfo ? <textarea aria-label="Usage instructions" rows={3} maxLength={1000} value={usageInstructions} onChange={(event) => setUsageInstructions(event.target.value)} placeholder="Enter approved product use, storage, or handling information." /> : selectedMedicine.usageInstructions || 'No approved usage instructions recorded.'}</dd></div>
            </dl>
            {canManageClinicalInfo && <p className="medicine-form-guidance">Verify directions against approved product information; do not infer or independently create dosing advice.</p>}
            {clinicalError && <p className="medicine-form-error" role="alert">{clinicalError}</p>}
            {clinicalMessage && <p className="medicine-clinical-message" role="status">{clinicalMessage}</p>}
            <div className="medicine-modal-actions">
              {clinicalEditMode
                ? <><button type="button" className="medicine-cancel-button" onClick={() => { setClinicalEditMode(false); setClinicalError(''); setDosageInstructions(selectedMedicine.dosageInstructions ?? ''); setUsageInstructions(selectedMedicine.usageInstructions ?? '') }}>Cancel</button><button type="button" className="medicine-save-button" onClick={saveClinicalInfo}><Check size={14} /> Save verified directions</button></>
                : <><button type="button" className="medicine-cancel-button" onClick={() => setSelectedMedicine(null)}>Close</button>{canManageClinicalInfo && <button type="button" className="medicine-save-button" onClick={() => { setDosageInstructions(selectedMedicine.dosageInstructions ?? ''); setUsageInstructions(selectedMedicine.usageInstructions ?? ''); setClinicalError(''); setClinicalMessage(''); setClinicalEditMode(true) }}><Pencil size={14} /> Edit approved directions</button>}</>}
            </div>
          </section>
        </div>
      )}

      {isEditorOpen && createPortal(
        <div className="medicine-modal-backdrop medicine-modal-backdrop--editor" role="presentation">
          <section className="medicine-editor-modal" role="dialog" aria-modal="true" aria-labelledby="medicine-editor-title">
            <header><span className="medicine-editor-icon"><Pill size={18} /></span><div><h2 id="medicine-editor-title">{isOwner ? editingId !== null ? 'Edit medicine' : 'Add medicine' : 'Request a medicine'}</h2><p>{isOwner ? 'Enter catalog and stock details.' : 'Submit the medicine name and category for Owner review.'}</p></div><button type="button" className="medicine-modal-close" aria-label="Close dialog" onClick={resetEditor}><X size={18} /></button></header>
            <form onSubmit={saveMedicine}>
              <label htmlFor="medicine-name">Medicine name</label><input id="medicine-name" list="medicine-name-options" maxLength={180} value={name} onChange={(event) => setName(event.target.value)} placeholder="Search or enter a new medicine" autoFocus required />
              <datalist id="medicine-name-options">{medicineNameSuggestions.map((medicineName) => <option key={medicineName} value={medicineName} />)}</datalist>
              <small className="medicine-form-hint">Choose an existing catalog name or type a new one.</small>
              <label htmlFor="medicine-category">Category</label><select id="medicine-category" value={category} onChange={(event) => setCategory(event.target.value)} required>
                {categories.length === 0 && <option value="">{isCatalogLoading ? 'Loading categories...' : 'No categories available'}</option>}
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              {isOwner && <>
              <section className="medicine-image-editor" aria-label="Medicine image">
                <div><b>Medicine image</b><small>One shared image appears across all branches and catalog views.</small></div>
                <label htmlFor="medicine-image-upload">Upload from your laptop</label>
                <input id="medicine-image-upload" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => { selectMedicineImage(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
                <label htmlFor="medicine-image-url">Or paste an image URL</label>
                <input id="medicine-image-url" type="url" maxLength={2048} value={imageUrl} onChange={(event) => changeImageUrl(event.target.value)} placeholder="https://example.com/medicine.webp" />
                <div className="medicine-image-preview" aria-label="Medicine image preview">
                  {imagePreview && !imagePreviewError
                    ? <img src={imagePreview} alt="Medicine image preview" onError={() => setImagePreviewError('Image preview could not be loaded. Check the URL or choose another image.')} />
                    : <MedicineImage alt="Medicine preview" />}
                  {imagePreviewError && <p role="status">{imagePreviewError}</p>}
                  {!imagePreview && <small>No image selected. A medicine placeholder will be shown.</small>}
                </div>
                {(imageUrl || uploadedImage) && <button className="medicine-image-remove" type="button" onClick={() => { setImageUrl(''); setUploadedImage(null); setImagePreview(''); setImagePreviewError('') }}>Remove image</button>}
                <small className="medicine-image-help">JPG, JPEG, PNG or WEBP · max 650 KB. External images must use HTTP or HTTPS.</small>
              </section>
              <div className="medicine-number-fields"><div><label htmlFor="medicine-price">Unit price (ETB)</label><input id="medicine-price" type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0.00" /></div><div><label htmlFor="medicine-stock">Stock units</label><input id="medicine-stock" type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} placeholder="0" /></div></div>
              <label htmlFor="medicine-reorder">Reorder level</label><input id="medicine-reorder" type="number" min="0" step="1" value={reorderAt} onChange={(event) => setReorderAt(event.target.value)} /></>}
              {formError && <p className="medicine-form-error" role="alert">{formError}</p>}
              <div className="medicine-modal-actions"><button type="button" className="medicine-cancel-button" onClick={resetEditor}>Cancel</button><button type="submit" className="medicine-save-button"><Check size={14} />{isOwner ? editingId !== null ? 'Save changes' : 'Add medicine' : 'Submit request'}</button></div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default MedicineManagement
