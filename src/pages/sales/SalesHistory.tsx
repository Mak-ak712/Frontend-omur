import { useEffect, useState } from 'react'
import { ArrowLeft, Banknote, CalendarDays, Check, ChevronDown, CircleDollarSign, CreditCard, Eye, FileText, Package, Printer, Search, ShoppingBag, SlidersHorizontal, Smartphone, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { hasPermission } from '../../config/permissions.ts'
import { formatETB } from '../../utils/currency.ts'
import type { ApprovalRequest, SaleRefundApprovalPayload } from '../../storage/approvalRequests.ts'
import type { SaleRecord } from './salesStorage.ts'
import { listSales, refundSale, type ApiSale } from '../../api/sales.ts'
import { createApproval, listApprovals } from '../../api/workflow.ts'
import './SalesHistory.css'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatTimestamp } from '../../utils/dateTime.ts'

const money = formatETB
const saleUnitCount = (sale: SaleRecord) => sale.lines.reduce((sum, line) => sum + line.quantity, 0)

interface SalesHistoryProps {
  onNavigatePOS: () => void
}

function SalesHistory({ onNavigatePOS }: SalesHistoryProps) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const canRequestRefund = user !== null && hasPermission(user.role, 'sales:refunds:request')
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [refundRequests, setRefundRequests] = useState<ApprovalRequest<SaleRefundApprovalPayload>[]>([])
  const [referenceTime] = useState(() => Date.now())
  const [query, setQuery] = useState('')
  const [dateRange, setDateRange] = useState('Last 30 days')
  const [paymentFilter, setPaymentFilter] = useState('All payments')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null)
  const [refundReason, setRefundReason] = useState('')
  const [refundMessage, setRefundMessage] = useState('')
  const [refundError, setRefundError] = useState('')

  useEffect(() => {
    let active = true
    listSales()
      .then((records: ApiSale[]) => {
        if (!active) return
        setSales(records.map((sale) => ({
          reference: sale.reference,
          date: sale.date,
          customer: sale.customer,
          branchId: sale.branchId,
          payment: sale.payment,
          lines: sale.lines,
          subtotal: sale.subtotal,
          discount: sale.discount,
          total: sale.total,
          status: sale.status,
        })))
      })
      .catch((loadError) => setRefundError(loadError instanceof Error ? loadError.message : 'Could not load sales.'))
    listApprovals()
      .then((requests) => {
        if (!active) return
        setRefundRequests(requests
          .filter((request) => request.type === 'sale-refund')
          .map((request) => ({
            id: request.id,
            type: 'sale-refund',
            title: request.title,
            description: request.description,
            requester: request.requester,
            createdAt: request.createdAt,
            status: request.status,
            payload: request.payload as SaleRefundApprovalPayload,
          })))
      })
      .catch((error) => setRefundError(error instanceof Error ? error.message : 'Could not load refund requests.'))
    return () => {
      active = false
    }
  }, [])

  const visibleSales = isOwner ? sales : sales.filter((sale) => sale.branchId === user?.branchId)
  const completedSales = visibleSales.filter((sale) => sale.status === 'Completed')
  const totalRevenue = completedSales.reduce((sum, sale) => sum + sale.total, 0)
  const totalItems = completedSales.reduce((sum, sale) => sum + sale.lines.reduce((itemSum, line) => itemSum + line.quantity, 0), 0)
  const todayKey = dateKeyInTimeZone(referenceTime, timeZone)
  const todaySales = completedSales.filter((sale) => dateKeyInTimeZone(sale.date, timeZone) === todayKey).length
  const filteredSales = visibleSales.filter((sale) => {
    const matchesSearch = `${sale.reference} ${sale.customer} ${sale.payment} ${sale.lines.map((line) => line.name).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesPayment = paymentFilter === 'All payments' || sale.payment === paymentFilter
    const matchesStatus = statusFilter === 'All statuses' || sale.status === statusFilter
    const ageDays = (referenceTime - new Date(sale.date).getTime()) / 86400000
    const matchesDate = dateRange === 'All time' || (ageDays >= 0 && ageDays <= Number(dateRange.replace(/\D/g, '')))
    return matchesSearch && matchesPayment && matchesStatus && matchesDate
  }).sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())

  const markRefunded = async (sale: SaleRecord) => {
    try {
      await refundSale(sale.reference)
      setSales((current) => current.map((item) => item.reference === sale.reference ? { ...item, status: 'Refunded' } : item))
      setRefundError('')
    } catch (error) {
      console.error('Could not mark the sale refunded.', error)
      setRefundError(error instanceof Error ? error.message : 'Could not refund this sale.')
    }
  }

  const requestRefund = async () => {
    if (!selectedSale || !user || selectedSale.status !== 'Completed') return
    const reason = refundReason.trim()
    if (!reason) {
      setRefundError('Enter a reason for the return or refund request.')
      return
    }
    const currentRequests = await listApprovals().catch(() => [])
    if (currentRequests.some((request) => request.type === 'sale-refund' && request.status === 'Pending' &&
      (request.payload as SaleRefundApprovalPayload).saleReference === selectedSale.reference)) {
      setRefundError('A refund request is already pending for this sale.')
      return
    }
    try {
      await createApproval({
        type: 'sale-refund',
        title: `Refund request: ${selectedSale.reference}`,
        description: reason,
        payload: {
          saleReference: selectedSale.reference,
          branchId: selectedSale.branchId ?? user.branchId ?? 'main',
          reason,
        },
      })
      setRefundMessage('Request sent to the Owner for review. Stock will not be changed automatically.')
      setRefundError('')
      setRefundReason('')
    } catch (error) {
      console.error('Could not submit the refund request.', error)
      setRefundError('Could not submit the request. Please check browser storage and try again.')
    }
  }

  const openSaleDetails = (sale: SaleRecord) => {
    setSelectedSale(sale)
    setRefundReason('')
    setRefundMessage('')
    setRefundError('')
  }

  const selectedSaleRequest = selectedSale
    ? refundRequests.find((request) => request.payload.saleReference === selectedSale.reference)
    : undefined
  const paymentIcon = (payment: string) => payment === 'Cash' ? <Banknote size={13} /> : payment === 'Card' ? <CreditCard size={13} /> : <Smartphone size={13} />

  return (
    <section className="sales-history-page" aria-labelledby="sales-history-title">
      <div className="sales-history-heading">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Sales History</b></div><h1 id="sales-history-title">Sales History &amp; Details</h1><p>Review completed transactions and customer receipts.</p></div>
        <button className="sales-history-back" type="button" onClick={onNavigatePOS}><ArrowLeft size={14} /> Back to POS</button>
      </div>

      <section className="sales-history-summary" aria-label="Sales summary">
        <article><span className="sales-summary-icon sales-summary-icon--today"><ShoppingBag size={17} /></span><div><small>Sales today</small><strong>{todaySales}</strong></div><span className="sales-summary-note">Transactions</span></article>
        <article><span className="sales-summary-icon sales-summary-icon--revenue"><CircleDollarSign size={17} /></span><div><small>Completed revenue</small><strong>{money(totalRevenue)}</strong></div><span className="sales-summary-note">All completed sales</span></article>
        <article><span className="sales-summary-icon sales-summary-icon--items"><Package size={17} /></span><div><small>Units sold</small><strong>{totalItems}</strong></div><span className="sales-summary-note">Completed sales</span></article>
      </section>

      <section className="sales-history-table-panel" aria-label="Sales register">
        <div className="sales-history-table-heading"><div><h2>Transaction register</h2><p>{filteredSales.length} of {visibleSales.length} sales</p></div><div className="sales-history-controls">
          <label className="sales-history-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search sales" aria-label="Search sales" /></label>
          <label className="sales-history-filter"><CalendarDays size={13} /><select value={dateRange} onChange={(event) => setDateRange(event.target.value)} aria-label="Filter by date"><option>Last 30 days</option><option>Last 7 days</option><option>Last 90 days</option><option>All time</option></select><ChevronDown size={12} /></label>
          <label className="sales-history-filter"><SlidersHorizontal size={13} /><select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)} aria-label="Filter by payment method"><option>All payments</option><option>Cash</option><option>Mobile money</option></select><ChevronDown size={12} /></label>
          <label className="sales-history-filter"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by sale status"><option>All statuses</option><option>Completed</option><option>Refunded</option></select><ChevronDown size={12} /></label>
        </div></div>

        <div className="sales-history-table-scroll"><table className="sales-history-table"><thead><tr><th scope="col">Date &amp; time</th><th scope="col">Reference</th><th scope="col">Customer</th><th scope="col">Items</th><th scope="col">Payment</th><th scope="col">Total</th><th scope="col">Status</th><th scope="col" className="sales-history-actions-heading">Actions</th></tr></thead><tbody>
          {filteredSales.map((sale) => <tr key={sale.reference}><td><span className="history-date"><CalendarDays size={13} />{formatTimestamp(sale.date, timeZone)}</span></td><td><code>{sale.reference}</code></td><td><b className="history-customer">{sale.customer}</b></td><td>{saleUnitCount(sale)} {saleUnitCount(sale) === 1 ? 'unit' : 'units'}</td><td><span className="history-payment">{paymentIcon(sale.payment)}{sale.payment}</span></td><td className="history-total">{money(sale.total)}</td><td><span className={`history-status history-status--${sale.status.toLowerCase()}`}><i />{sale.status}</span></td><td><div className="history-actions"><button type="button" className="history-details-button" aria-label={`View ${sale.reference} details`} onClick={() => openSaleDetails(sale)}><Eye size={13} /> Details</button></div></td></tr>)}
          {filteredSales.length === 0 && <tr><td colSpan={8} className="history-empty">No sales match these filters.</td></tr>}
        </tbody></table></div>
        <footer className="sales-history-footer"><span>Showing <b>{filteredSales.length}</b> of <b>{visibleSales.length}</b> transactions</span><span>Sales data saved on this device</span></footer>
      </section>

      {selectedSale && <div className="sales-detail-backdrop" role="presentation"><section className="sales-detail-modal" role="dialog" aria-modal="true" aria-labelledby="sale-detail-title"><header><span className="sales-detail-icon"><FileText size={18} /></span><div><h2 id="sale-detail-title">Sale details</h2><p>{selectedSale.reference}</p></div><button type="button" className="sales-detail-close" aria-label="Close sale details" onClick={() => setSelectedSale(null)}><X size={18} /></button></header>
        <div className="sales-detail-meta"><div><small>Date &amp; time</small><b>{formatTimestamp(selectedSale.date, timeZone)}</b></div><div><small>Customer</small><b>{selectedSale.customer}</b></div><div><small>Payment method</small><b>{selectedSale.payment}</b></div><div><small>Status</small><span className={`history-status history-status--${selectedSale.status.toLowerCase()}`}><i />{selectedSale.status}</span></div></div>
        <div className="sales-detail-items"><h3>Items purchased</h3><table><thead><tr><th>Medicine</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>{selectedSale.lines.map((line, index) => <tr key={`${line.name}-${index}`}><td>{line.name}</td><td>{line.quantity}</td><td>{money(line.price)}</td><td>{money(line.quantity * line.price)}</td></tr>)}</tbody></table></div>
        <div className="sales-detail-totals"><div><span>Subtotal</span><b>{money(selectedSale.subtotal)}</b></div><div><span>Discount</span><b>-{money(selectedSale.discount)}</b></div><div className="sales-detail-grand"><span>Total paid</span><strong>{money(selectedSale.total)}</strong></div></div>
        {refundMessage && <p className="sales-refund-feedback" role="status">{refundMessage}</p>}
        {refundError && <p className="sales-refund-error" role="alert">{refundError}</p>}
        {canRequestRefund && selectedSale.status === 'Completed' && <section className="sales-refund-request">
          {selectedSaleRequest?.status === 'Pending'
            ? <p>A refund request is pending Owner review.</p>
            : <><label htmlFor="sales-refund-reason">Return / refund reason</label><textarea id="sales-refund-reason" maxLength={300} value={refundReason} onChange={(event) => setRefundReason(event.target.value)} placeholder="Explain why this sale needs a return or refund review." /><button type="button" onClick={requestRefund}>Request Owner review</button></>}
          {selectedSaleRequest?.status === 'Rejected' && <p className="sales-refund-previous-status">The Owner rejected the previous request. You may submit a new request with more details.</p>}
        </section>}
        <div className="sales-detail-actions"><button type="button" className="sales-detail-cancel" onClick={() => { setSelectedSale(null); setRefundError(''); setRefundMessage('') }}>Close</button><button type="button" className="sales-detail-print" onClick={() => window.print()}><Printer size={13} /> Print</button>{isOwner && selectedSale.status === 'Completed' && <button type="button" className="sales-detail-refund" onClick={() => markRefunded(selectedSale)}><Check size={13} /> Mark refunded</button>}</div>
      </section></div>}
    </section>
  )
}

export default SalesHistory
