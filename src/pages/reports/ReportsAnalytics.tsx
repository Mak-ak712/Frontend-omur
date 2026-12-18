import { useEffect, useState } from 'react'
import { BarChart3, CalendarDays, ChevronDown, CircleDollarSign, Download, FileText, Package, TrendingUp, Wallet, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../../context/AuthContext.tsx'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import type { ExpenseRecord } from '../../storage/companyExpenses.ts'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'
import type { SaleRecord } from '../sales/salesStorage.ts'
import './ReportsAnalytics.css'
import { getReportSummary } from '../../api/finance.ts'
import { listSales } from '../../api/sales.ts'
import { listPurchases } from '../../api/procurement.ts'
import { listExpenses } from '../../api/finance.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, monthKeyInTimeZone, monthLabelInTimeZone } from '../../utils/dateTime.ts'

const branchColors = ['#365B3D', '#20A84B', '#F0F5EF', '#294B32', '#6B7280']
const money = (amount: number) => `ETB ${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`

function ReportsAnalytics({ onNavigateHome }: { onNavigateHome: () => void }) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const branchDirectory = useCompanyBranches()
  const isOwner = user?.role === 'OWNER'
  const assignedBranchName = branchDirectory.find((item) => item.id === user?.branchId)?.name ?? 'Main Branch'
  const [period, setPeriod] = useState('Last 6 months')
  const [branch, setBranch] = useState('All branches')
  const [notice, setNotice] = useState('')
  const [now] = useState(() => Date.now())
  const [apiSummary, setApiSummary] = useState<{ sales: number; purchases: number; expenses: number; profit: number } | null>(null)
  const [saleRecords, setSaleRecords] = useState<SaleRecord[]>([])
  const [purchaseRecords, setPurchaseRecords] = useState<PurchaseRecord[]>([])
  const [expenseRecords, setExpenseRecords] = useState<ExpenseRecord[]>([])

  useEffect(() => {
    let active = true
    Promise.all([
      getReportSummary(period, isOwner && branch !== 'All branches'
        ? branchDirectory.find((item) => item.name === branch)?.id
        : undefined),
      listSales(),
      listPurchases(),
      listExpenses(),
    ])
      .then(([summary, salesResult, purchaseResult, expenseResult]) => {
        if (!active) return
        setApiSummary({
          sales: Number(summary.sales) || 0,
          purchases: Number(summary.purchases) || 0,
          expenses: Number(summary.expenses) || 0,
          profit: Number(summary.profit) || 0,
        })
        setSaleRecords(salesResult.map((sale) => ({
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
        setPurchaseRecords(purchaseResult.map((purchase, index) => ({
          id: index + 1,
          reference: purchase.reference,
          branchId: purchase.branchId,
          purchaseDate: purchase.purchaseDate,
          expectedDate: purchase.expectedDate,
          supplier: purchase.supplier,
          status: purchase.status,
          items: purchase.items.map((item, lineIndex) => ({
            id: lineIndex + 1,
            medicine: item.medicine,
            quantity: item.quantity,
            unitCost: item.unitCost,
            receivedQuantity: item.receivedQuantity,
          })),
          notes: purchase.notes,
        })))
        setExpenseRecords(expenseResult.map((expense, index) => ({
          id: index + 1,
          title: expense.title,
          category: expense.category,
          branch: expense.branch,
          branchId: expense.branchId,
          date: expense.date,
          amount: expense.amount,
          status: expense.status,
        })))
      })
      .catch((error) => {
        if (active) setNotice(error instanceof Error ? error.message : 'Could not load report data.')
      })
    return () => { active = false }
  }, [period, branch, isOwner, branchDirectory])

  const reportBranch = isOwner ? branch : assignedBranchName
  const selectedBranchId = reportBranch === 'All branches'
    ? null
    : branchDirectory.find((item) => item.name === reportBranch)?.id ?? user?.branchId ?? 'main'
  const [currentYear, currentMonth] = dateKeyInTimeZone(now, timeZone).split('-').map(Number)
  const monthCount = period === 'Last 6 months' ? 6 : currentMonth
  const firstMonth = period === 'Last 6 months'
    ? new Date(Date.UTC(currentYear, currentMonth - 1 - 5, 1))
    : new Date(Date.UTC(currentYear, 0, 1))
  const rangeStart = firstMonth.getTime()
  const rangeEnd = now
  const inRange = (value: string) => {
    const time = new Date(value).getTime()
    return Number.isFinite(time) && time >= rangeStart && time <= rangeEnd
  }
  const allSalesRecords = saleRecords.filter((sale) => sale.status === 'Completed' && inRange(sale.date))
  const salesRecords = allSalesRecords.filter((sale) =>
    selectedBranchId === null || (sale.branchId ?? 'main') === selectedBranchId
  )
  const completedPurchaseRecords = purchaseRecords.filter((purchase) =>
    purchase.status === 'Completed' &&
    (selectedBranchId === null || (purchase.branchId ?? 'main') === selectedBranchId) &&
    inRange(purchase.purchaseDate),
  )
  const completedExpenseRecords = expenseRecords.filter((expense) => {
    const expenseBranchId = expense.branchId ?? branchDirectory.find((item) => item.name === expense.branch)?.id ?? 'main'
    return expense.status !== 'Rejected' &&
      expense.status !== 'Awaiting approval' &&
      (selectedBranchId === null || expenseBranchId === selectedBranchId) &&
      inRange(expense.date)
  })
  const purchaseValue = (purchase: PurchaseRecord) =>
    purchase.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0)
  const sales = apiSummary?.sales ?? salesRecords.reduce((sum, sale) => sum + sale.total, 0)
  const purchases = apiSummary?.purchases ?? completedPurchaseRecords.reduce((sum, purchase) => sum + purchaseValue(purchase), 0)
  const expenses = apiSummary?.expenses ?? completedExpenseRecords.reduce((sum, expense) => sum + expense.amount, 0)
  const profit = apiSummary?.profit ?? sales - purchases - expenses
  const months = Array.from({ length: monthCount }, (_, index) => new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index, 1)))
  const trend = months.map((month) => {
    const key = monthKeyInTimeZone(month, timeZone)
    const monthSales = salesRecords.filter((sale) => monthKeyInTimeZone(sale.date, timeZone) === key).reduce((sum, sale) => sum + sale.total, 0)
    const monthPurchases = completedPurchaseRecords.filter((purchase) => monthKeyInTimeZone(purchase.purchaseDate, timeZone) === key).reduce((sum, purchase) => sum + purchaseValue(purchase), 0)
    const monthExpenses = completedExpenseRecords.filter((expense) => monthKeyInTimeZone(expense.date, timeZone) === key).reduce((sum, expense) => sum + expense.amount, 0)
    return { month: monthLabelInTimeZone(month, timeZone), sales: monthSales, purchases: monthPurchases, profit: monthSales - monthPurchases - monthExpenses }
  })
  const medicineTotals = new Map<string, { name: string; sold: number; revenue: number }>()
  for (const sale of salesRecords) {
    for (const line of sale.lines) {
      const current = medicineTotals.get(line.name) ?? { name: line.name, sold: 0, revenue: 0 }
      current.sold += line.quantity
      current.revenue += line.quantity * line.price
      medicineTotals.set(line.name, current)
    }
  }
  const reportTopMedicines = [...medicineTotals.values()].sort((left, right) => right.revenue - left.revenue).slice(0, 4)
  const branchSales = branchDirectory.map((item, index) => ({
    name: item.name,
    sales: allSalesRecords
      .filter((sale) => (sale.branchId ?? 'main') === item.id)
      .reduce((sum, sale) => sum + sale.total, 0),
    color: branchColors[index % branchColors.length],
  }))
  const companySales = branchSales.reduce((sum, item) => sum + item.sales, 0)
  const branchShares = branchSales.map((item) => ({
    ...item,
    value: companySales > 0 ? Math.round((item.sales / companySales) * 100) : 0,
  }))

  const exportReport = () => {
    const rows = [
      ['Ömür Report'],
      ['Period', period],
      ['Branch', reportBranch],
      [],
      ['Metric', 'Value'],
      ['Sales', sales],
      ['Purchases', purchases],
      ['Expenses', expenses],
      ['Profit', profit],
      [],
      ['Month', 'Sales', 'Purchases', 'Profit'],
      ...trend.map((item) => [item.month, item.sales, item.purchases, item.profit]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `omur-report-${period.toLowerCase().replaceAll(' ', '-')}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setNotice('Report exported as CSV.')
  }

  return (
    <section className="reports-page" aria-labelledby="reports-title">
      <div className="reports-heading-row">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Reports &amp; Analytics</b></div><h1 id="reports-title">Reports &amp; Analytics</h1><p>{isOwner ? 'Review sales performance, profit, and branch activity.' : `Review sales, inventory, and financial performance for ${assignedBranchName}.`}</p></div>
        <div className="reports-heading-actions">
          <label className="reports-filter"><CalendarDays size={14} /><select value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Report period"><option>Last 6 months</option><option>This year</option></select><ChevronDown size={12} /></label>
          {isOwner ? <label className="reports-filter"><BarChart3 size={14} /><select value={branch} onChange={(event) => setBranch(event.target.value)} aria-label="Report branch"><option>All branches</option>{branchDirectory.map((item) => <option key={item.id}>{item.name}</option>)}</select><ChevronDown size={12} /></label> : <span className="reports-filter"><BarChart3 size={14} />{assignedBranchName}</span>}
          <button className="reports-export-button" type="button" onClick={exportReport}><Download size={14} /> Export CSV</button>
        </div>
      </div>

      {notice && <div className="reports-feedback" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14} /></button></div>}

      <section className="report-kpi-grid" aria-label="Report summary">
        <article><span className="report-kpi-icon report-kpi-icon--sales"><CircleDollarSign size={17} /></span><div><small>Total sales</small><strong>{money(sales)}</strong></div><span className="report-kpi-change">{sales ? 'Selected period' : 'No sales recorded'}</span></article>
        <article><span className="report-kpi-icon report-kpi-icon--purchases"><Package size={17} /></span><div><small>Total purchases</small><strong>{money(purchases)}</strong></div><span className="report-kpi-change report-kpi-change--neutral">{sales ? `${Math.round((purchases / sales) * 100)}% of sales` : 'Selected period'}</span></article>
        <article><span className="report-kpi-icon report-kpi-icon--expenses"><Wallet size={17} /></span><div><small>Operating expenses</small><strong>{money(expenses)}</strong></div><span className="report-kpi-change report-kpi-change--expense">{sales ? `${Math.round((expenses / sales) * 100)}% of sales` : 'Selected period'}</span></article>
        <article><span className="report-kpi-icon report-kpi-icon--profit"><TrendingUp size={17} /></span><div><small>Net profit</small><strong>{money(profit)}</strong></div><span className="report-kpi-change">{sales ? `${Math.round((profit / sales) * 100)}% margin` : 'Selected period'}</span></article>
      </section>

      <section className="reports-chart-grid" aria-label="Report charts">
        <article className="reports-trend-panel"><div className="reports-panel-heading"><div><h2>Sales &amp; profit trend</h2><p>Monthly performance for {period.toLowerCase()}</p></div><div className="reports-chart-legend"><span><i className="reports-legend-sales" /> Sales</span><span><i className="reports-legend-profit" /> Profit</span></div></div><div className="reports-trend-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}><defs><linearGradient id="reportSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#365B3D" stopOpacity={0.18}/><stop offset="95%" stopColor="#365B3D" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid stroke="#DDE7DF" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 7.5 }} dy={8}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 7.5 }} tickFormatter={(value: number) => `${value.toLocaleString()} ETB`}/><Tooltip formatter={(value) => [money(Number(value))]} contentStyle={{ border: '1px solid #DDE7DF', borderRadius: 7, fontSize: 7.5 }}/><Area type="monotone" dataKey="sales" stroke="#365B3D" strokeWidth={2.5} fill="url(#reportSalesFill)"/><Area type="monotone" dataKey="profit" stroke="#20A84B" strokeWidth={2} fill="transparent"/></AreaChart></ResponsiveContainer></div></article>

        {isOwner && <article className="reports-branchover-panel"><div className="reports-panel-heading"><div><h2>Branch sales share</h2><p>Contribution by location</p></div></div><div className="reports-donut-wrap"><div className="reports-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={branchShares} dataKey="value" innerRadius="67%" outerRadius="91%" paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>{branchShares.map((item) => <Cell key={item.name} fill={item.color}/>)}</Pie></PieChart></ResponsiveContainer><div className="reports-donut-center"><strong>{companySales.toLocaleString()}</strong><span>ETB sales</span></div></div><ul>{branchShares.map((item) => <li key={item.name}><span><i style={{ backgroundColor: item.color }}/>{item.name}</span><b>{item.value}%</b></li>)}</ul></div></article>}
      </section>

      <section className="reports-bottom-grid" aria-label="Detailed reports">
        <article className="reports-medicine-panel"><div className="reports-panel-heading"><div><h2>Top medicines by revenue</h2><p>Best-performing products</p></div><span className="reports-panel-icon"><Package size={15}/></span></div><div className="reports-bar-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={reportTopMedicines} layout="vertical" margin={{ top: 4, right: 14, left: 4, bottom: 0 }}><CartesianGrid stroke="#DDE7DF" strokeDasharray="3 5" horizontal={false}/><XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 7.5 }} tickFormatter={(value: number) => `${value} ETB`}/><YAxis type="category" dataKey="name" width={118} axisLine={false} tickLine={false} tick={{ fill: '#365B3D', fontSize: 7.5 }}/><Tooltip formatter={(value) => [money(Number(value))]} contentStyle={{ border: '1px solid #DDE7DF', borderRadius: 7, fontSize: 7.5 }}/><Bar dataKey="revenue" fill="#365B3D" radius={[0,4,4,0]} barSize={12}/></BarChart></ResponsiveContainer></div></article>

        <article className="reports-file-panel"><div className="reports-panel-heading"><div><h2>Available reports</h2><p>Ready-to-export summaries</p></div><span className="reports-panel-icon reports-panel-icon--blue"><FileText size={15}/></span></div><div className="reports-file-list"><button type="button" onClick={() => setNotice('Sales summary is ready to export.')}><span><FileText size={14}/><b>Sales summary</b></span><Download size={13}/></button><button type="button" onClick={() => setNotice('Purchase report is ready to export.')}><span><FileText size={14}/><b>Purchase report</b></span><Download size={13}/></button><button type="button" onClick={() => setNotice('Expense report is ready to export.')}><span><FileText size={14}/><b>Expense report</b></span><Download size={13}/></button></div></article>
      </section>

      <footer className="reports-footer"><span>© 2025 Ömür Systems</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
    </section>
  )
}

export default ReportsAnalytics
