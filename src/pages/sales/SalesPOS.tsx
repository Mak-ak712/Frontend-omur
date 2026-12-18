import { useEffect, useState } from 'react'
import { Banknote, Check, ChevronDown, CircleAlert, Minus, Package, Plus, Printer, Search, ShoppingBag, Smartphone, Trash2, UserRound, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { hasPermission } from '../../config/permissions.ts'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import type { PharmacyBatch } from '../../storage/pharmacyInventory.ts'
import { getInventorySnapshot } from '../../api/inventory.ts'
import { getCatalogSnapshot, type ApiCatalogMedicine } from '../../api/catalog.ts'
import { completeDispensingHandoffPayment, listDispensingHandoffs, type ApiDispensingHandoff } from '../../api/pharmacy.ts'
import { formatETB } from '../../utils/currency.ts'
import type { SaleRecord } from './salesStorage.ts'
import { createSale as createApiSale, getPharmacistDiscountLimitApi, listCustomers, type ApiCustomer } from '../../api/sales.ts'
import './SalesPOS.css'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatTimestamp } from '../../utils/dateTime.ts'
import MedicineImage from '../../components/MedicineImage.tsx'
import SalesHistory from './SalesHistory.tsx'

interface Product {
  id: string
  visualIndex: number
  name: string
  category: string
  imageUrl: string | null
  price: number
  stock: number
}

interface CartLine {
  productId: string
  quantity: number
}

const money = formatETB

function productsForBranch(
  medicines: ApiCatalogMedicine[],
  branchId: string,
  batches: PharmacyBatch[],
  handoffs: ApiDispensingHandoff[],
  timeZone: string,
): Product[] {
  const today = dateKeyInTimeZone(new Date(), timeZone)
  const reservedByMedicine = handoffs
    .filter((handoff) => handoff.branchId === branchId && handoff.status === 'Awaiting payment')
    .flatMap((handoff) => handoff.items)
    .reduce((reserved, item) => reserved.set(item.medicine, (reserved.get(item.medicine) ?? 0) + item.quantity), new Map<string, number>())
  return medicines.map((medicine, visualIndex) => ({
    id: medicine.id,
    visualIndex,
    name: medicine.name,
    category: medicine.category,
    imageUrl: medicine.imageUrl,
    price: medicine.price,
    stock: Math.max(0, batches
      .filter((batch) => batch.branchId === branchId && batch.medicine === medicine.name && batch.expiryDate >= today)
      .reduce((sum, batch) => sum + batch.quantity, 0) - (reservedByMedicine.get(medicine.name) ?? 0)),
  }))
}

function SalesPOS({ onNavigateHome }: { onNavigateHome: () => void }) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const branches = useCompanyBranches()
  const isOwner = user?.role === 'OWNER'
  const canViewHistory = user !== null && hasPermission(user.role, 'sales:history')
  const [showSalesHistory, setShowSalesHistory] = useState(false)
  const [selectedBranchId, setSelectedBranchId] = useState(user?.branchId ?? 'main')
  const currentBranchId = isOwner ? selectedBranchId : user?.branchId ?? 'main'
  const currentBranchName = branches.find((branch) => branch.id === currentBranchId)?.name ?? 'Main Branch'
  const [inventoryBatches, setInventoryBatches] = useState<PharmacyBatch[]>([])
  const [catalogMedicines, setCatalogMedicines] = useState<ApiCatalogMedicine[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [productDataRequest, setProductDataRequest] = useState({ key: '', error: '' })
  const productDataKey = `${currentBranchId}:${timeZone}`
  const isProductDataLoading = productDataRequest.key !== productDataKey
  const productDataError = productDataRequest.key === productDataKey ? productDataRequest.error : ''
  const [cart, setCart] = useState<CartLine[]>([])
  const [category, setCategory] = useState('All items')
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState('')
  const [discountPercent, setDiscountPercent] = useState('0')
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Mobile money'>('Cash')
  const [notice, setNotice] = useState('')
  const [receipt, setReceipt] = useState<SaleRecord | null>(null)
  const [handoffs, setHandoffs] = useState<ApiDispensingHandoff[]>([])
  const [customers, setCustomers] = useState<ApiCustomer[]>([])
  const [pharmacistDiscountLimit, setPharmacistDiscountLimit] = useState(0)
  const isDiscountLimitedUser = user?.role === 'PHARMACIST'
  const canApplyDiscount = user !== null && hasPermission(user.role, 'sales:discounts:apply')
  const discountMaximum = isDiscountLimitedUser ? (canApplyDiscount ? pharmacistDiscountLimit : 0) : 100

  useEffect(() => {
    let active = true
    Promise.all([getCatalogSnapshot(), getInventorySnapshot(), listDispensingHandoffs()])
      .then(([catalog, inventory, handoffRecords]) => {
        if (!active) return
        setCatalogMedicines(catalog.medicines)
        setInventoryBatches(inventory.batches)
        setHandoffs(handoffRecords)
        setProducts(productsForBranch(catalog.medicines, currentBranchId, inventory.batches, handoffRecords, timeZone))
        setProductDataRequest({ key: productDataKey, error: '' })
      })
      .catch((error) => {
        if (!active) return
        const message = error instanceof Error ? error.message : 'Could not load catalog and inventory data.'
        setProductDataRequest({ key: productDataKey, error: message })
        setNotice(message)
      })
    return () => { active = false }
  }, [currentBranchId, productDataKey, timeZone])
  useEffect(() => {
    let active = true
    listCustomers()
      .then((records) => {
        if (active) setCustomers(records.filter((item) => item.branchId === currentBranchId))
      })
      .catch((error) => setNotice(error instanceof Error ? error.message : 'Could not load customers.'))
    return () => { active = false }
  }, [currentBranchId])
  useEffect(() => {
    let active = true
    getPharmacistDiscountLimitApi()
      .then((percent) => { if (active) setPharmacistDiscountLimit(percent) })
      .catch((error) => setNotice(error instanceof Error ? error.message : 'Could not load discount authorization.'))
    return () => { active = false }
  }, [])

  const categories = ['All items', ...new Set(catalogMedicines.map((medicine) => medicine.category))]
  const filteredProducts = products.filter((product) => {
    const matchesCategory = category === 'All items' || product.category === category
    const matchesSearch = `${product.name} ${product.category}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesCategory && matchesSearch
  })
  const cartDetails = cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId)
    return product ? [{ product, quantity: line.quantity, lineTotal: product.price * line.quantity }] : []
  })
  const subtotal = cartDetails.reduce((sum, line) => sum + line.lineTotal, 0)
  const appliedDiscountPercent = Math.min(discountMaximum, Math.max(0, Number(discountPercent) || 0))
  const discount = subtotal * appliedDiscountPercent / 100
  const total = subtotal - discount
  const cartQuantity = cart.reduce((sum, line) => sum + line.quantity, 0)
  const pendingHandoffs = handoffs.filter((handoff) => handoff.branchId === currentBranchId && handoff.status === 'Awaiting payment')

  const addProduct = (product: Product) => {
    const inCart = cart.find((line) => line.productId === product.id)?.quantity ?? 0
    if (product.stock <= inCart) {
      setNotice(`${product.name} has no more units available.`)
      return
    }
    setCart((current) => {
      const existing = current.find((line) => line.productId === product.id)
      return existing
        ? current.map((line) => line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current, { productId: product.id, quantity: 1 }]
    })
    setNotice('')
  }

  const changeQuantity = (productId: string, delta: number) => {
    const product = products.find((item) => item.id === productId)
    const currentQuantity = cart.find((line) => line.productId === productId)?.quantity ?? 0
    if (delta > 0 && product && currentQuantity >= product.stock) {
      setNotice(`Only ${product.stock} units of ${product.name} are available.`)
      return
    }
    setCart((current) => current.flatMap((line) => {
      if (line.productId !== productId) return [line]
      const quantity = line.quantity + delta
      return quantity > 0 ? [{ ...line, quantity }] : []
    }))
    setNotice('')
  }

  const removeProduct = (productId: string) => setCart((current) => current.filter((line) => line.productId !== productId))

  const completeSale = async () => {
    if (cartDetails.length === 0) {
      setNotice('Add at least one item before completing the sale.')
      return
    }
    const branch = branches.find((item) => item.id === currentBranchId)
    if (!branch) {
      setNotice('The selected branch could not be found.')
      return
    }
    try {
      const payload = await createApiSale({
        branchId: currentBranchId,
        customer: customer.trim() || 'Walk-in customer',
        payment: paymentMethod,
        discount,
        lines: cartDetails.map(({ product, quantity }) => ({
          name: product.name,
          quantity,
          price: product.price,
        })),
      })
      const sale = (payload as { sale: SaleRecord }).sale
      setReceipt(sale)
      setCart([])
      setCustomer('')
      setDiscountPercent('0')
      setNotice('')
      try {
        const [inventory, handoffRecords] = await Promise.all([getInventorySnapshot(), listDispensingHandoffs()])
        setInventoryBatches(inventory.batches)
        setHandoffs(handoffRecords)
        setProducts(productsForBranch(catalogMedicines, currentBranchId, inventory.batches, handoffRecords, timeZone))
      } catch (refreshError) {
        const message = refreshError instanceof Error ? refreshError.message : 'Could not refresh inventory data.'
        setNotice(`Sale completed, but inventory could not be refreshed: ${message}`)
      }
    } catch (saleError) {
      setNotice(saleError instanceof Error ? saleError.message : 'Could not complete the sale.')
    }
  }

  const completeHandoffSale = async (handoff: ApiDispensingHandoff) => {
    const currentHandoff = handoffs.find((item) => item.id === handoff.id && item.status === 'Awaiting payment')
    if (!currentHandoff || currentHandoff.branchId !== currentBranchId) {
      setNotice('This dispensing handoff is no longer available at the current branch.')
      return
    }
    const branch = branches.find((item) => item.id === currentHandoff.branchId)
    if (!branch) {
      setNotice('The dispensing branch could not be found.')
      return
    }

    const lines = currentHandoff.items.map((item) => ({ name: item.medicine, quantity: item.quantity, price: item.price }))
    try {
      const payload = await createApiSale({
        branchId: currentHandoff.branchId,
        customer: currentHandoff.patient,
        payment: paymentMethod,
        discount: 0,
        lines,
        handoffId: currentHandoff.id,
      })
      const sale = (payload as { sale: SaleRecord }).sale
      await completeDispensingHandoffPayment(currentHandoff.id, sale.reference)
      setReceipt(sale)
    } catch (error) {
      console.error('Could not complete the dispensing handoff sale.', error)
      setNotice(error instanceof Error ? error.message : 'Could not complete payment for this handoff.')
      return
    }
    try {
      const [inventory, handoffRecords] = await Promise.all([getInventorySnapshot(), listDispensingHandoffs()])
      setInventoryBatches(inventory.batches)
      setHandoffs(handoffRecords)
      setProducts(productsForBranch(catalogMedicines, currentBranchId, inventory.batches, handoffRecords, timeZone))
    } catch (refreshError) {
      const message = refreshError instanceof Error ? refreshError.message : 'Could not refresh inventory data.'
      setNotice(`Payment was recorded, but inventory could not be refreshed: ${message}`)
    }
    setCart([])
    setNotice('')
  }

  const closeReceipt = () => setReceipt(null)

  if (showSalesHistory) {
    return <SalesHistory onNavigatePOS={() => setShowSalesHistory(false)} />
  }

  return (
    <main className="pos-page" aria-labelledby="pos-page-title">
      <header className="pos-header">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Sales &amp; POS</b></div><h1 id="pos-page-title">Sales &amp; POS</h1><p>Build a sale and check out your customer at {currentBranchName}.</p></div>
        <div className="pos-header-actions">{isOwner ? <label className="pos-branch-select"><Package size={14} /><select value={selectedBranchId} onChange={(event) => { const nextBranchId = event.target.value; setSelectedBranchId(nextBranchId); setProducts(productsForBranch(catalogMedicines, nextBranchId, inventoryBatches, handoffs, timeZone)); setCart([]); setNotice('') }} aria-label="Current branch">{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><ChevronDown size={13} /></label> : <span className="pos-branch-select"><Package size={14} />{currentBranchName}</span>}{canViewHistory && <button className="pos-history-button" type="button" onClick={() => setShowSalesHistory(true)}>Sales history</button>}<button className="pos-history-button" type="button" onClick={onNavigateHome}>Dashboard</button></div>
      </header>

      {pendingHandoffs.length > 0 && <section className="pos-handoff-panel" aria-label="Pharmacist dispensing handoffs">
        <div className="pos-handoff-heading"><div><h2>Pharmacist handoffs</h2><p>Confirm payment to record the sale and deduct the selected batch.</p></div><span>{pendingHandoffs.length} awaiting payment</span></div>
        {pendingHandoffs.map((handoff) => <article key={handoff.id}><div><b>{handoff.patient}</b><small>{handoff.prescriptionId ?? handoff.id} · {handoff.items.map((item) => `${item.medicine} × ${item.quantity} · ${item.batchNumber}`).join(', ')}</small></div><strong>{money(handoff.items.reduce((sum, item) => sum + item.quantity * item.price, 0))}</strong><button type="button" onClick={() => completeHandoffSale(handoff)}><Check size={14} /> Process payment</button></article>)}
      </section>}

      <div className="pos-workspace">
        <section className="pos-catalog" aria-label="Medicine catalog">
          <div className="pos-catalog-header"><div><h2>Medicine catalog</h2><p>{filteredProducts.length} products available</p></div><label className="pos-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search medicines..." aria-label="Search medicines" /><kbd>⌘ K</kbd></label></div>
          <div className="pos-category-list" role="tablist" aria-label="Medicine categories">{categories.map((item) => <button key={item} type="button" role="tab" aria-selected={category === item} className={category === item ? 'pos-category pos-category--active' : 'pos-category'} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="pos-product-grid">
            {productDataError && <p className="pos-empty-products" role="alert">{productDataError}</p>}
            {!productDataError && isProductDataLoading && <p className="pos-empty-products" role="status">Loading medicine catalog...</p>}
            {!productDataError && !isProductDataLoading && filteredProducts.map((product) => <button className={`pos-product${product.stock === 0 ? ' pos-product--unavailable' : ''}`} type="button" key={product.id} onClick={() => addProduct(product)} disabled={product.stock === 0}>
              <span className={`pos-product-art pos-product-art--${product.visualIndex % 4}`}><MedicineImage src={product.imageUrl} alt={product.name} /></span>
              <span className="pos-product-meta"><b>{product.name}</b><small>{product.category}</small></span>
              <span className="pos-product-bottom"><strong>{money(product.price)}</strong><small className={product.stock <= 40 ? 'pos-stock-warning' : ''}>{product.stock === 0 ? 'Out of stock' : `${product.stock} in stock`}</small></span>
              <span className="pos-product-add"><Plus size={14} /> Add</span>
            </button>)}
            {!productDataError && !isProductDataLoading && filteredProducts.length === 0 && <p className="pos-empty-products">No medicines match your search.</p>}
          </div>
        </section>

        <aside className="pos-cart-panel" aria-label="Current sale">
          <div className="pos-cart-heading"><div><h2>Current sale</h2><p>{cartQuantity} {cartQuantity === 1 ? 'unit' : 'units'} in cart</p></div><span className="pos-cart-icon"><ShoppingBag size={17} /></span></div>
          <label className="pos-customer-field"><span>Customer <small>Optional</small></span><span><UserRound size={15} /><input value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="Walk-in customer" list="pos-branch-customers" /><datalist id="pos-branch-customers">{customers.map((item) => <option key={item.id} value={item.name}>{item.phone}</option>)}</datalist></span></label>

          <div className="pos-cart-items">
            {cartDetails.map(({ product, quantity, lineTotal }) => <article className="pos-cart-item" key={product.id}><span className={`pos-cart-item-icon pos-cart-item-icon--${product.visualIndex % 4}`}><MedicineImage src={product.imageUrl} alt={product.name} /></span><div className="pos-cart-item-info"><b>{product.name}</b><small>{money(product.price)} each</small><div className="pos-quantity-control"><button type="button" aria-label={`Decrease ${product.name}`} onClick={() => changeQuantity(product.id, -1)}><Minus size={12} /></button><span>{quantity}</span><button type="button" aria-label={`Increase ${product.name}`} onClick={() => changeQuantity(product.id, 1)}><Plus size={12} /></button></div></div><div className="pos-cart-item-end"><strong>{money(lineTotal)}</strong><button type="button" aria-label={`Remove ${product.name}`} onClick={() => removeProduct(product.id)}><Trash2 size={13} /></button></div></article>)}
            {cartDetails.length === 0 && <div className="pos-cart-empty"><span><ShoppingBag size={20} /></span><b>Your sale is empty</b><small>Add medicines from the catalog to get started.</small></div>}
          </div>

          <div className="pos-payment"><p>Payment method</p><div className="pos-payment-options" role="group" aria-label="Payment method"><button type="button" aria-pressed={paymentMethod === 'Cash'} className={paymentMethod === 'Cash' ? 'pos-payment-option pos-payment-option--selected' : 'pos-payment-option'} onClick={() => setPaymentMethod('Cash')}><Banknote size={15} />Cash</button><button type="button" aria-pressed={paymentMethod === 'Mobile money'} className={paymentMethod === 'Mobile money' ? 'pos-payment-option pos-payment-option--selected' : 'pos-payment-option'} onClick={() => setPaymentMethod('Mobile money')}><Smartphone size={15} />Mobile</button></div></div>

          <label className="pos-discount-field"><span>Discount {isDiscountLimitedUser ? `(max ${pharmacistDiscountLimit}%)` : ''}</span><span><input type="number" min="0" max={discountMaximum} value={discountPercent} disabled={isDiscountLimitedUser && (!canApplyDiscount || pharmacistDiscountLimit === 0)} onChange={(event) => setDiscountPercent(event.target.value)} aria-label="Discount percentage" /><small>%</small></span></label>
          {isDiscountLimitedUser && (!canApplyDiscount || pharmacistDiscountLimit === 0) && <p className="pos-discount-help">An Owner or Manager has not authorized pharmacist discounts.</p>}
          <div className="pos-total-lines"><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>Discount</span><b>-{money(discount)}</b></div><div className="pos-grand-total"><span>Total</span><strong>{money(total)}</strong></div></div>
          {notice && <p className="pos-notice" role="status">{notice}</p>}
          <button className="pos-checkout-button" type="button" onClick={completeSale} disabled={cartDetails.length === 0}><Check size={16} /> Complete sale <span>{money(total)}</span></button>
          <p className="pos-secure-note"><CircleAlert size={12} /> Sale will reduce available inventory.</p>
        </aside>
      </div>

      {receipt && <div className="pos-modal-backdrop" role="presentation"><section className="pos-receipt-modal" role="dialog" aria-modal="true" aria-labelledby="pos-receipt-title"><header><span className="pos-receipt-success"><Check size={20} /></span><button type="button" className="pos-modal-close" aria-label="Close receipt" onClick={closeReceipt}><X size={18} /></button></header><p className="pos-receipt-eyebrow">SALE COMPLETE</p><h2 id="pos-receipt-title">Thank you</h2><p className="pos-receipt-reference">{receipt.reference}</p><div className="pos-receipt-meta"><span>{formatTimestamp(receipt.date, timeZone)}</span><span>{receipt.customer}</span><span>Paid by {receipt.payment}</span></div><div className="pos-receipt-lines">{receipt.lines.map((line, index) => <div key={`${line.name}-${index}`}><span>{line.quantity} × {line.name}</span><b>{money(line.quantity * line.price)}</b></div>)}</div><div className="pos-receipt-total"><span>Total paid</span><strong>{money(receipt.total)}</strong></div><button type="button" className="pos-receipt-done" onClick={closeReceipt}><Check size={14} /> Done</button><button type="button" className="pos-print-button" onClick={() => window.print()}><Printer size={13} /> Print receipt</button></section></div>}
    </main>
  )
}

export default SalesPOS
