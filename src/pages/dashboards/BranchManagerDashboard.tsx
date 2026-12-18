import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Pill,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { hasPermission, type Role } from '../../config/permissions.ts'
import type { CompanyBranch } from '../../storage/companyBranches.ts'
import type { ExpenseRecord } from '../../storage/companyExpenses.ts'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'
import type { StaffUser } from '../../api/staff.ts'
import type {
  CatalogMedicineRecord,
  PharmacyBatch,
  StockMovement,
  StockTransferRecord,
} from '../../storage/pharmacyInventory.ts'
import type { SaleRecord } from '../sales/salesStorage.ts'
import { formatETB } from '../../utils/currency.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { dateKeyInTimeZone, formatTimestamp, monthKeyInTimeZone, monthLabelInTimeZone } from '../../utils/dateTime.ts'

interface BranchManagerDashboardProps {
  role: Role
  branch: CompanyBranch | undefined
  sales: SaleRecord[]
  batches: PharmacyBatch[]
  catalog: CatalogMedicineRecord[]
  purchases: PurchaseRecord[]
  expenses: ExpenseRecord[]
  employees: StaffUser[]
  movements: StockMovement[]
  transfers: StockTransferRecord[]
  onNavigate: (label: string) => void
}

function BranchManagerDashboard({
  role,
  branch,
  sales,
  batches,
  catalog,
  purchases,
  expenses,
  employees,
  movements,
  transfers,
  onNavigate,
}: BranchManagerDashboardProps) {
  const branchId = branch?.id
  const branchName = branch?.name ?? 'Unassigned branch'
  const { timeZone } = useOrganizationTimezone()
  const [now] = useState(() => new Date())
  const todayKey = dateKeyInTimeZone(now, timeZone)
  const monthKey = monthKeyInTimeZone(now, timeZone)
  const todayStart = Date.parse(`${todayKey}T00:00:00Z`)
  const branchSales = sales.filter((sale) => (sale.branchId ?? 'main') === branchId)
  const completedSales = branchSales.filter((sale) => sale.status === 'Completed')
  const todaySales = completedSales.filter((sale) => dateKeyInTimeZone(sale.date, timeZone) === todayKey)
  const monthlySales = completedSales.filter((sale) => monthKeyInTimeZone(sale.date, timeZone) === monthKey)
  const branchBatches = batches.filter((batch) => batch.branchId === branchId)
  const branchEmployees = employees.filter((employee) => employee.branchName === branchName)
  const branchPurchases = purchases.filter((purchase) => (purchase.branchId ?? 'main') === branchId)
  const branchExpenses = expenses.filter((expense) => (expense.branchId ?? (expense.branch === 'Main Branch' ? 'main' : '')) === branchId)
  const branchTransfers = transfers.filter((transfer) => transfer.from === branchName || transfer.to === branchName)
  const stockUnits = branchBatches
    .filter((batch) => batch.quantity > 0 && batch.expiryDate >= todayKey)
    .reduce((sum, batch) => sum + batch.quantity, 0)
  const expiringCount = branchBatches.filter((batch) => {
    if (batch.quantity <= 0) return false
    const remaining = (Date.parse(`${batch.expiryDate}T00:00:00Z`) - todayStart) / 86400000
    return remaining >= 0 && remaining <= 90
  }).length
  const medicineNames = new Set([
    ...catalog.map((medicine) => medicine.name),
    ...branchBatches.map((batch) => batch.medicine),
  ])
  let lowStockCount = 0
  for (const name of medicineNames) {
    const available = branchBatches
      .filter((batch) => batch.medicine === name && batch.expiryDate >= todayKey)
      .reduce((sum, batch) => sum + batch.quantity, 0)
    const reorderAt = catalog.find((medicine) => medicine.name === name)?.reorderAt ?? 30
    if (available <= reorderAt) lowStockCount += 1
  }
  const completedPurchaseSpend = branchPurchases
    .filter((purchase) => purchase.status === 'Completed')
    .reduce((sum, purchase) => sum + purchase.items.reduce((lineSum, item) => lineSum + item.quantity * item.unitCost, 0), 0)
  const recordedExpenses = branchExpenses
    .filter((expense) => expense.status !== 'Rejected')
    .reduce((sum, expense) => sum + expense.amount, 0)
  const branchProfit = completedSales.reduce((sum, sale) => sum + sale.total, 0) - completedPurchaseSpend - recordedExpenses
  const pendingPurchases = branchPurchases.filter((purchase) => ['Awaiting approval', 'Pending'].includes(purchase.status)).length
  const incomingTransfers = branchTransfers.filter((transfer) =>
    transfer.to === branchName && ['Pending', 'Approved'].includes(transfer.status),
  ).length

  const monthlyTrend = Array.from({ length: 6 }, (_, index) => {
    const [year, currentMonth] = monthKey.split('-').map(Number)
    const month = new Date(Date.UTC(year, currentMonth - 1 - 5 + index, 1))
    const yearMonth = monthKeyInTimeZone(month, timeZone)
    return {
      month: monthLabelInTimeZone(month, timeZone),
      sales: completedSales
        .filter((sale) => monthKeyInTimeZone(sale.date, timeZone) === yearMonth)
        .reduce((sum, sale) => sum + sale.total, 0),
    }
  })

  const totals = new Map<string, { quantity: number; revenue: number }>()
  for (const sale of completedSales) {
    for (const line of sale.lines) {
      const current = totals.get(line.name) ?? { quantity: 0, revenue: 0 }
      current.quantity += line.quantity
      current.revenue += line.quantity * line.price
      totals.set(line.name, current)
    }
  }
  const topMedicines = [...totals.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort((left, right) => right.quantity - left.quantity)
    .slice(0, 5)

  const recentActivities = [
    ...branchSales.map((sale) => ({
      id: `sale-${sale.reference}`,
      title: 'Sale recorded',
      detail: `${sale.reference} · ${formatETB(sale.total)}`,
      date: sale.date,
    })),
    ...branchBatches.map((batch) => ({
      id: `batch-${batch.id}`,
      title: `Stock on hand: ${batch.medicine}`,
      detail: `${batch.quantity} units · Batch ${batch.batchNumber}`,
      date: batch.expiryDate,
    })),
    ...branchPurchases.map((purchase) => ({
      id: `purchase-${purchase.id}`,
      title: `Purchase ${purchase.status.toLowerCase()}`,
      detail: `${purchase.reference} · ${purchase.supplier}`,
      date: purchase.purchaseDate,
    })),
    ...branchExpenses.map((expense) => ({
      id: `expense-${expense.id}`,
      title: `Expense ${expense.status.toLowerCase()}`,
      detail: `${expense.title} · ${formatETB(expense.amount)}`,
      date: expense.date,
    })),
    ...movements.filter((movement) => movement.branchId === branchId).map((movement) => ({
      id: `movement-${movement.id}`,
      title: `${movement.kind}: ${movement.medicine}`,
      detail: `${movement.direction.toLowerCase()} ${movement.quantity} units`,
      date: movement.createdAt,
    })),
  ].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, 5)

  const stats = [
    ...(hasPermission(role, 'sales:view') ? [
      { label: "Today's sales", value: formatETB(todaySales.reduce((sum, sale) => sum + sale.total, 0)), icon: CircleDollarSign, tone: 'mint', note: `${todaySales.length} transactions` },
      { label: 'Monthly sales', value: formatETB(monthlySales.reduce((sum, sale) => sum + sale.total, 0)), icon: TrendingUp, tone: '#365B3D', note: 'This month' },
    ] : []),
    ...(hasPermission(role, 'inventory:view') ? [
      { label: 'Stock units', value: stockUnits.toLocaleString(), icon: Boxes, tone: 'amber', note: 'Unexpired stock' },
      { label: 'Low-stock medicines', value: String(lowStockCount), icon: Pill, tone: 'lilac', note: 'At this branch' },
      { label: 'Expiring medicines', value: String(expiringCount), icon: CalendarDays, tone: 'amber', note: 'Within 90 days' },
    ] : []),
    ...(hasPermission(role, 'users:manage') ? [
      { label: 'Active employees', value: String(branchEmployees.filter((employee) => employee.status === 'ACTIVE').length), icon: Users, tone: '#365B3D', note: 'Assigned to this branch' },
    ] : []),
    ...(hasPermission(role, 'reports:financial') ? [
      { label: 'Branch profit', value: formatETB(branchProfit), icon: Wallet, tone: 'mint', note: 'Sales less purchases and expenses' },
    ] : []),
    ...(hasPermission(role, 'procurement:view') ? [
      { label: 'Pending purchases', value: String(pendingPurchases), icon: Clock3, tone: 'lilac', note: 'Awaiting action' },
    ] : []),
    ...(hasPermission(role, 'transfers:view') ? [
      { label: 'Incoming transfers', value: String(incomingTransfers), icon: ArrowRight, tone: '#365B3D', note: 'Pending or approved' },
    ] : []),
  ]

  if (!branch) {
    return <section className="manager-dashboard-empty" role="status">Your account is not assigned to a branch. Contact the Owner to update your account.</section>
  }

  return (
    <section className="manager-dashboard" aria-labelledby="manager-dashboard-title">
      <div className="manager-dashboard-heading">
        <div><p>BRANCH WORKSPACE</p><h2 id="manager-dashboard-title">{branch.name}</h2><span>Branch Manager · {branch.location}</span></div>
        <div className="manager-dashboard-actions">
          {hasPermission(role, 'users:manage') && <button type="button" onClick={() => onNavigate('Users')}>Manage staff</button>}
          {hasPermission(role, 'sales:view') && <button type="button" onClick={() => onNavigate('Sales & POS')}>Open POS</button>}
        </div>
      </div>

      <section className="stats-grid" aria-label={`${branch.name} summary`}>
        {stats.map(({ label, value, icon: Icon, tone, note }) => (
          <article className="stat-card" key={label}>
            <div className="stat-card__top"><span className={`stat-icon stat-icon--${tone}`}><Icon size={18} /></span></div>
            <p className="stat-label">{label}</p>
            <div className="stat-value-row"><strong>{value}</strong></div>
            <small className="stat-note">{note}</small>
          </article>
        ))}
      </section>

      {hasPermission(role, 'sales:view') && (
        <section className="manager-analytics-grid" aria-label="Branch sales and top medicines">
          <article className="panel manager-sales-panel">
            <div className="panel-heading"><div><h2>Sales performance</h2><p>{branch.name} · Last 6 months · ETB</p></div></div>
            <div className="sales-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrend} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <defs><linearGradient id="managerSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#365B3D" stopOpacity={0.2} /><stop offset="95%" stopColor="#365B3D" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid stroke="#DDE7DF" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 7.5 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 7.5 }} tickFormatter={(value: number) => formatETB(value, 0)} />
                  <Tooltip formatter={(value) => [formatETB(Number(value)), 'Sales']} contentStyle={{ border: '1px solid #DDE7DF', borderRadius: 8, fontSize: 7.5 }} />
                  <Area type="monotone" dataKey="sales" stroke="#365B3D" strokeWidth={2.5} fill="url(#managerSalesFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="panel manager-top-medicines">
            <div className="panel-heading"><div><h2>Top-selling medicines</h2><p>By units sold at {branch.name}</p></div></div>
            {topMedicines.length > 0 ? <ol>{topMedicines.map((item, index) => <li key={item.name}><span>{index + 1}</span><div><b>{item.name}</b><small>{item.quantity} units sold</small></div><strong>{formatETB(item.revenue)}</strong></li>)}</ol> : <p className="manager-empty">No completed sales have been recorded for this branch yet.</p>}
          </article>
        </section>
      )}

      <section className="owner-overview-grid" aria-label={`${branch.name} activity`}>
        {hasPermission(role, 'users:manage') && (
          <article className="owner-overview-panel">
            <div className="owner-overview-heading"><div><h2>Branch team</h2><p>Active employees assigned to {branch.name}</p></div><button type="button" onClick={() => onNavigate('Users')}>Manage <ArrowRight size={13} /></button></div>
            <ul className="owner-activity-list">
              {branchEmployees.filter((employee) => employee.status === 'ACTIVE').slice(0, 5).map((employee) => <li key={employee.id}><span className="owner-activity-dot" /><div><b>{employee.name}</b><small>{employee.role === 'MANAGER' ? 'Manager' : 'Pharmacist'}</small></div><span className="manager-employee-status">Active</span></li>)}
              {branchEmployees.filter((employee) => employee.status === 'ACTIVE').length === 0 && <li className="owner-activity-empty">No active employees are assigned to this branch.</li>}
            </ul>
          </article>
        )}
        <article className="owner-overview-panel">
          <div className="owner-overview-heading"><div><h2>Recent branch activity</h2><p>Latest activity at {branch.name}</p></div><button type="button" onClick={() => onNavigate(hasPermission(role, 'reports:sales') ? 'Reports' : 'Inventory')}>View details <ArrowRight size={13} /></button></div>
          <ul className="owner-activity-list">
            {recentActivities.map((activity) => <li key={activity.id}><span className="owner-activity-dot" /><div><b>{activity.title}</b><small>{activity.detail}</small></div><time>{formatTimestamp(activity.date, timeZone, { month: 'short', day: 'numeric' })}</time></li>)}
            {recentActivities.length === 0 && <li className="owner-activity-empty">No activity has been recorded for this branch yet.</li>}
          </ul>
        </article>
      </section>
    </section>
  )
}

export default BranchManagerDashboard
