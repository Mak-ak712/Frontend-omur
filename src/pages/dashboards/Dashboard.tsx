import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Pill,
  Percent,
  Search,
  Settings,
  ShoppingCart,
  TrendingUp,
  Truck,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import BranchManagement from '../branches/BranchManagement.tsx'
import BranchManagerDashboard from './BranchManagerDashboard.tsx'
import MedicineManagement from '../medicines/MedicineManagement.tsx'
import { useAuth } from '../../context/AuthContext.tsx'
import { hasPermission, type Permission, type Role } from '../../config/permissions.ts'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { listStaffUsers, type StaffUser } from '../../api/staff.ts'
import { getInventorySnapshot } from '../../api/inventory.ts'
import { formatETB } from '../../utils/currency.ts'
import type { ExpenseRecord } from '../../storage/companyExpenses.ts'
import { createApiBranch } from '../../api/branches.ts'
import { listApprovals, resolveApproval } from '../../api/workflow.ts'
import { listAccessRequests, reviewAccessRequest, type AccessRequest } from '../../api/accessRequests.ts'
import { listSales, refundSale, type ApiSale } from '../../api/sales.ts'
import { listPurchases, type ApiPurchase } from '../../api/procurement.ts'
import { listExpenses, type ApiExpense } from '../../api/finance.ts'
import { listStockTransfers, type ApiStockTransfer } from '../../api/transfers.ts'
import { getCatalogSnapshot } from '../../api/catalog.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { addCalendarDays, calendarDaysBetween, dateKeyInTimeZone, formatDateOnly, formatTimestamp } from '../../utils/dateTime.ts'
import type { PurchaseRecord } from '../../storage/purchaseOrders.ts'
import {
  type ApprovalRequest,
  type BranchCreateApprovalPayload,
  type SaleRefundApprovalPayload,
  type UserAccessApprovalPayload,
} from '../../storage/approvalRequests.ts'
import type { SaleRecord } from '../sales/salesStorage.ts'
import {
  type CatalogMedicineRecord,
  type PharmacyBatch,
  type StockMovement,
  type StockTransferRecord,
} from '../../storage/pharmacyInventory.ts'
import './Dashboard.css'

const OwnerInventoryModule = lazy(() => import('../inventory/OwnerInventoryModule.tsx'))
const SupplierManagement = lazy(() => import('../procurement/SupplierManagement.tsx'))
const PurchaseManagement = lazy(() => import('../procurement/PurchaseManagement.tsx'))
const SalesPOS = lazy(() => import('../sales/SalesPOS.tsx'))
const SalesHistory = lazy(() => import('../sales/SalesHistory.tsx'))
const SalesDiscountSettings = lazy(() => import('../sales/SalesDiscountSettings.tsx'))
const CashierCustomers = lazy(() => import('../sales/CashierCustomers.tsx'))
const InventoryStaffDashboard = lazy(() => import('./InventoryStaffDashboard.tsx'))
const StockReceiving = lazy(() => import('../inventory/StockReceiving.tsx'))
const StockTransfers = lazy(() => import('../transfers/StockTransfers.tsx'))
const ExpenseManagement = lazy(() => import('../expenses/ExpenseManagement.tsx'))
const ReportsAnalytics = lazy(() => import('../reports/ReportsAnalytics.tsx'))
const SettingsManagement = lazy(() => import('../settings/SettingsManagement.tsx'))
const NotificationsCenter = lazy(() => import('../system/NotificationsCenter.tsx'))
const PharmacyWorkspace = lazy(() => import('../pharmacy/PharmacyWorkspace.tsx'))
const AccessDenied = lazy(() => import('../system/AccessDenied.tsx'))
const UserManagement = lazy(() => import('../users/UserManagement.tsx'))
const MyProfile = lazy(() => import('../users/MyProfile.tsx'))
const ChangePassword = lazy(() => import('../auth/ChangePassword.tsx'))

const sidebarItems = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Branches', icon: Building2 },
  { label: 'Users', icon: Users },
  { label: 'Medicines', icon: Pill },
  { label: 'Prescriptions', icon: FileCheck2 },
  { label: 'Dispensing', icon: PackageCheck },
  { label: 'Inventory', icon: Boxes },
  { label: 'Customers', icon: UserRound },
  { label: 'Purchases', icon: ShoppingCart },
  { label: 'Purchase Orders', icon: ClipboardList },
  { label: 'Suppliers', icon: Truck },
  { label: 'Stock Receiving', icon: ArrowDownToLine },
  { label: 'Sales & POS', icon: CircleDollarSign },
  { label: 'Discount Authorization', icon: Percent },
  { label: 'Transfers', icon: Truck },
  { label: 'Expenses', icon: Wallet },
  { label: 'Reports', icon: ClipboardList },
  { label: 'Settings', icon: Settings },
  { label: 'Notifications', icon: Bell },
  { label: 'Returns', icon: ClipboardList },
]

const sidebarPermissions: Record<string, Permission> = {
  Dashboard: 'dashboard:view',
  Branches: 'branches:manage',
  Users: 'users:manage',
  Medicines: 'medicines:view',
  Prescriptions: 'prescriptions:view',
  Dispensing: 'prescriptions:manage',
  Inventory: 'inventory:view',
  Customers: 'customers:view',
  Purchases: 'procurement:view',
  'Purchase Orders': 'procurement:view',
  Suppliers: 'suppliers:view',
  'Stock Receiving': 'procurement:receive',
  'Sales & POS': 'sales:view',
  'Discount Authorization': 'sales:discounts',
  Transfers: 'transfers:view',
  Expenses: 'expenses:view',
  Reports: 'reports:sales',
  Settings: 'settings:manage',
  Notifications: 'notifications:view',
  Returns: 'sales:refunds:request',
}

const pagePermissions: Record<string, Permission> = {
  ...sidebarPermissions,
  'Sales History': 'sales:history',
  'My Profile': 'profile:view',
  'Change Password': 'password:change',
  Notifications: 'notifications:view',
}

interface DashboardProps {
  onSignOut: () => void
}

type SalesOverviewPeriod = 'This Week' | 'This Month' | 'This Year' | 'Custom Date Range'
const salesOverviewPeriods: SalesOverviewPeriod[] = ['This Week', 'This Month', 'This Year', 'Custom Date Range']

interface SalesOverviewPoint {
  key: string
  label: string
  tooltipLabel: string
  sales: number
  purchases: number
}

function Dashboard({ onSignOut }: DashboardProps) {
  const { user } = useAuth()
  const { timeZone, timeZoneError } = useOrganizationTimezone()
  const branchDirectory = useCompanyBranches()
  const role: Role = user?.role ?? 'OWNER'
  const displayName = user?.name ?? 'Owner'
  const [activeItem, setActiveItem] = useState('Dashboard')
  const [period, setPeriod] = useState('This month')
  const [salesPeriod, setSalesPeriod] = useState<SalesOverviewPeriod>('This Month')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [batches, setBatches] = useState<PharmacyBatch[]>([])
  const [catalogMedicines, setCatalogMedicines] = useState<CatalogMedicineRecord[]>([])
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([])
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([])
  const [employees, setEmployees] = useState<StaffUser[]>([])
  const [userAccessRequests, setUserAccessRequests] = useState<ApprovalRequest<UserAccessApprovalPayload>[]>([])
  const [publicAccessRequests, setPublicAccessRequests] = useState<AccessRequest[]>([])
  const [branchRequests, setBranchRequests] = useState<ApprovalRequest<BranchCreateApprovalPayload>[]>([])
  const [saleRefundRequests, setSaleRefundRequests] = useState<ApprovalRequest<SaleRefundApprovalPayload>[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([])
  const [todayTimestamp] = useState(() => Date.now())
  const todayIso = dateKeyInTimeZone(todayTimestamp, timeZone)
  const isInventoryStaffDashboard = role === 'INVENTORY_STAFF' && activeItem === 'Dashboard'
  const inventoryDashboardBranchName = branchDirectory.find((branch) => branch.id === user?.branchId)?.name ?? 'All branches'
  const inventoryDashboardDate = `${inventoryDashboardBranchName}, ${formatDateOnly(todayIso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`
  const [purchaseReceivingId, setPurchaseReceivingId] = useState<number | undefined>()

  useEffect(() => {
    if (activeItem !== 'Dashboard') return
    let active = true
    const refreshApiApprovals = () => {
      if (role !== 'OWNER') return
      Promise.all([listApprovals(), listAccessRequests()])
        .then(([requests, accessRequests]) => {
          if (!active) return
          setPublicAccessRequests(accessRequests)
          setUserAccessRequests(requests
            .filter((request) => request.type === 'user-access' && request.status === 'Pending')
            .map((request) => ({ ...request, payload: request.payload as UserAccessApprovalPayload, createdAt: request.createdAt }))
          )
          setBranchRequests(requests
            .filter((request) => request.type === 'branch-create' && request.status === 'Pending')
            .map((request) => ({ ...request, payload: request.payload as BranchCreateApprovalPayload, createdAt: request.createdAt }))
          )
          setSaleRefundRequests(requests
            .filter((request) => request.type === 'sale-refund' && request.status === 'Pending')
            .map((request) => ({ ...request, payload: request.payload as SaleRefundApprovalPayload, createdAt: request.createdAt }))
          )
        })
        .catch((error) => {
          if (active) setNotice(error instanceof Error ? error.message : 'Could not load approval requests.')
        })
    }
    refreshApiApprovals()
    Promise.all([listSales(), listPurchases(), listExpenses(), listStockTransfers(), getCatalogSnapshot()])
      .then(([saleRecords, purchaseRecords, expenseRecords, transferRecords, catalog]) => {
        if (!active) return
        setCatalogMedicines(catalog.medicines.map((medicine, index) => ({
          id: index + 1,
          name: medicine.name,
          category: medicine.category,
          price: medicine.price,
          stock: 0,
          reorderAt: medicine.reorderAt,
        })))
        setSales(saleRecords.map((sale: ApiSale): SaleRecord => ({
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
        setPurchases(purchaseRecords.map((purchase: ApiPurchase): PurchaseRecord => ({
          id: Number(String(purchase.reference).split('-').at(-1)) || 0,
          reference: purchase.reference,
          branchId: purchase.branchId,
          purchaseDate: purchase.purchaseDate,
          expectedDate: purchase.expectedDate,
          supplier: purchase.supplier,
          status: purchase.status,
          items: purchase.items.map((item, index) => ({
            id: index + 1,
            medicine: item.medicine,
            quantity: item.quantity,
            unitCost: item.unitCost,
            receivedQuantity: item.receivedQuantity,
          })),
          notes: purchase.notes,
        })))
        setExpenses(expenseRecords.map((expense: ApiExpense, index): ExpenseRecord => ({
          id: index + 1,
          title: expense.title,
          category: expense.category,
          branch: expense.branch,
          branchId: expense.branchId,
          date: expense.date,
          amount: expense.amount,
          status: expense.status,
        })))
        setTransfers(transferRecords.map((transfer: ApiStockTransfer): StockTransferRecord => ({
          id: Number(String(transfer.reference).split('-').at(-1)) || 0,
          reference: transfer.reference,
          medicine: transfer.medicine,
          from: transfer.from,
          to: transfer.to,
          quantity: transfer.quantity,
          date: transfer.date,
          status: transfer.status,
          notes: transfer.notes,
        })))
      })
      .catch((error) => {
        if (active) setNotice(error instanceof Error ? error.message : 'Could not load dashboard records.')
      })
    return () => {
      active = false
    }
  }, [activeItem, role])

  useEffect(() => {
    let active = true
    getInventorySnapshot()
      .then((inventory) => {
        if (!active) return
        setBatches(inventory.batches)
        setMovements(inventory.movements)
      })
      .catch((error: unknown) => {
        console.error('Could not load dashboard inventory data.', error)
        if (active) setNotice(`Could not load inventory data: ${error instanceof Error ? error.message : 'The request failed.'}`)
      })
    return () => { active = false }
  }, [activeItem])

  useEffect(() => {
    if (activeItem !== 'Dashboard' || (role !== 'OWNER' && role !== 'MANAGER')) return
    let active = true
    listStaffUsers()
      .then((staff) => {
        if (active) setEmployees(staff)
      })
      .catch((error: unknown) => {
        console.error('Could not load employee totals.', error)
        if (active) setNotice(`Could not load employee data: ${error instanceof Error ? error.message : 'The request failed.'}`)
      })
    return () => {
      active = false
    }
  }, [activeItem, role])

  const lowStockAlertCount = branchDirectory.reduce((count, branch) => {
    const names = new Set([
      ...catalogMedicines.map((item) => item.name),
      ...batches.filter((batch) => batch.branchId === branch.id).map((batch) => batch.medicine),
    ])
    for (const name of names) {
      const available = batches
        .filter((batch) => batch.branchId === branch.id && batch.medicine === name && batch.expiryDate >= todayIso)
        .reduce((sum, batch) => sum + batch.quantity, 0)
      const reorderAt = catalogMedicines.find((medicine) => medicine.name === name)?.reorderAt ?? 0
      if (available <= reorderAt) count += 1
    }
    return count
  }, 0)
  const sidebarLowStockAlertCount = role === 'OWNER' || role === 'INVENTORY_STAFF'
    ? lowStockAlertCount
    : (() => {
      const branchId = user?.branchId
      if (!branchId) return 0
      const medicineNames = new Set([
        ...catalogMedicines.map((item) => item.name),
        ...batches.filter((batch) => batch.branchId === branchId).map((batch) => batch.medicine),
      ])
      return [...medicineNames].filter((name) => {
        const available = batches
          .filter((batch) => batch.branchId === branchId && batch.medicine === name && batch.expiryDate >= todayIso)
          .reduce((sum, batch) => sum + batch.quantity, 0)
        const reorderAt = catalogMedicines.find((medicine) => medicine.name === name)?.reorderAt ?? 0
        return available <= reorderAt
      }).length
    })()

  const expiringMedicineCount = batches.filter((batch) => {
    const daysRemaining = calendarDaysBetween(todayIso, batch.expiryDate)
    return daysRemaining >= 0 && daysRemaining <= 90
  }).length
  const totalSales = sales.filter((sale) => sale.status === 'Completed').reduce((sum, sale) => sum + sale.total, 0)
  const totalExpenses = expenses.filter((expense) => expense.status !== 'Rejected').reduce((sum, expense) => sum + expense.amount, 0)
  const purchaseSpend = purchases.filter((purchase) => purchase.status === 'Completed')
    .reduce((sum, purchase) => sum + purchase.items.reduce((lineSum, item) => lineSum + item.quantity * item.unitCost, 0), 0)
  const totalProfit = totalSales - totalExpenses - purchaseSpend
  const pendingPurchaseApprovals = purchases.filter((purchase) => purchase.status === 'Awaiting approval')
  const pendingExpenseApprovals = expenses.filter((expense) => expense.status === 'Awaiting approval')
  const pendingTransferApprovals = transfers.filter((transfer) => transfer.status === 'Pending')

  const salesDateRange = useMemo(() => {
    if (!todayIso) return null
    if (salesPeriod === 'Custom Date Range') {
      return customStartDate && customEndDate && customStartDate <= customEndDate
        ? { start: customStartDate, end: customEndDate }
        : null
    }

    if (salesPeriod === 'This Week') {
      const weekday = new Date(`${todayIso}T00:00:00Z`).getUTCDay()
      return { start: addCalendarDays(todayIso, -((weekday + 6) % 7)), end: todayIso }
    }
    if (salesPeriod === 'This Year') return { start: `${todayIso.slice(0, 4)}-01-01`, end: todayIso }
    return { start: `${todayIso.slice(0, 7)}-01`, end: todayIso }
  }, [customEndDate, customStartDate, salesPeriod, todayIso])

  const salesOverview = useMemo(() => {
    if (!salesDateRange) return { points: [] as SalesOverviewPoint[], salesTotal: 0, purchaseTotal: 0 }

    const { start, end } = salesDateRange
    const inRange = (date: string) => date !== '' && date >= start && date <= end
    const recordDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : dateKeyInTimeZone(value, timeZone)
    const selectedSales = sales
      .filter((sale) => sale.status === 'Completed')
      .map((sale) => ({ date: recordDateKey(sale.date), amount: sale.total }))
      .filter((sale) => inRange(sale.date))
    const selectedPurchases = purchases
      .filter((purchase) => purchase.status === 'Completed')
      .map((purchase) => ({
        date: recordDateKey(purchase.purchaseDate),
        amount: purchase.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0),
      }))
      .filter((purchase) => inRange(purchase.date))
    const salesTotal = selectedSales.reduce((sum, sale) => sum + sale.amount, 0)
    const purchaseTotal = selectedPurchases.reduce((sum, purchase) => sum + purchase.amount, 0)
    const dayCount = calendarDaysBetween(start, end) + 1
    const bucket = salesPeriod === 'This Year' || (salesPeriod === 'Custom Date Range' && dayCount > 180)
      ? 'month'
      : salesPeriod === 'Custom Date Range' && dayCount > 45
        ? 'week'
        : 'day'
    const weekStart = (date: string) => {
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
      return addCalendarDays(date, -((weekday + 6) % 7))
    }
    const bucketKey = (date: string) => bucket === 'month' ? date.slice(0, 7) : bucket === 'week' ? weekStart(date) : date
    const amounts = new Map<string, { sales: number; purchases: number }>()
    for (const sale of selectedSales) {
      const key = bucketKey(sale.date)
      const current = amounts.get(key) ?? { sales: 0, purchases: 0 }
      current.sales += sale.amount
      amounts.set(key, current)
    }
    for (const purchase of selectedPurchases) {
      const key = bucketKey(purchase.date)
      const current = amounts.get(key) ?? { sales: 0, purchases: 0 }
      current.purchases += purchase.amount
      amounts.set(key, current)
    }

    const points: SalesOverviewPoint[] = []
    const addPoint = (key: string, label: string, tooltipLabel: string) => {
      const totals = amounts.get(key) ?? { sales: 0, purchases: 0 }
      points.push({ key, label, tooltipLabel, ...totals })
    }

    if (bucket === 'day') {
      for (let date = start; date <= end; date = addCalendarDays(date, 1)) {
        addPoint(
          date,
          formatDateOnly(date, { month: 'short', day: 'numeric' }),
          formatDateOnly(date, { month: 'long', day: 'numeric', year: 'numeric' }),
        )
      }
    } else if (bucket === 'week') {
      for (let week = weekStart(start); week <= end; week = addCalendarDays(week, 7)) {
        const periodStart = week < start ? start : week
        const weekEnd = addCalendarDays(week, 6)
        const periodEnd = weekEnd > end ? end : weekEnd
        addPoint(
          week,
          `${formatDateOnly(periodStart, { month: 'short', day: 'numeric' })}–${formatDateOnly(periodEnd, { month: 'short', day: 'numeric' })}`,
          `${formatDateOnly(periodStart, { month: 'long', day: 'numeric', year: 'numeric' })} – ${formatDateOnly(periodEnd, { month: 'long', day: 'numeric', year: 'numeric' })}`,
        )
      }
    } else {
      for (let month = `${start.slice(0, 7)}-01`; month <= end;) {
        addPoint(
          month.slice(0, 7),
          formatDateOnly(month, { month: 'short', year: 'numeric' }),
          formatDateOnly(month, { month: 'long', year: 'numeric' }),
        )
        const [year, monthNumber] = month.split('-').map(Number)
        month = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10)
      }
    }

    return { points, salesTotal, purchaseTotal }
  }, [purchases, sales, salesDateRange, salesPeriod, timeZone])

  const branchData = useMemo(() => {
    const colors = ['#365B3D', '#20A84B', '#294B32', '#6B7280', '#F0F5EF']
    const branchSales = branchDirectory.map((branch, index) => ({
      id: branch.id,
      name: branch.name,
      color: colors[index % colors.length],
      amount: sales.filter((sale) => (sale.branchId ?? 'main') === branch.id && sale.status === 'Completed')
        .reduce((sum, sale) => sum + sale.total, 0),
    }))
    return branchSales.map((branch) => ({
      ...branch,
      value: totalSales === 0 ? 0 : branch.amount / totalSales * 100,
    }))
  }, [branchDirectory, sales, totalSales])

  const recentActivities = useMemo(() => [
    ...sales.map((sale) => ({
      id: `sale-${sale.reference}`,
      title: 'Sale recorded',
      detail: `${sale.reference} · ${formatETB(sale.total)}`,
      date: sale.date,
    })),
    ...movements.map((movement) => ({
      id: `movement-${movement.id}`,
      title: `${movement.kind}: ${movement.medicine}`,
      detail: `${movement.branch} · ${movement.direction.toLowerCase()} ${movement.quantity}`,
      date: movement.createdAt,
    })),
    ...pendingPurchaseApprovals.map((purchase) => ({
      id: `purchase-${purchase.id}`,
      title: 'Purchase approval requested',
      detail: `${purchase.reference} · ${purchase.supplier}`,
      date: purchase.purchaseDate,
    })),
    ...pendingExpenseApprovals.map((expense) => ({
      id: `expense-${expense.id}`,
      title: 'Expense approval requested',
      detail: `${expense.title} · ${formatETB(expense.amount)}`,
      date: expense.date,
    })),
  ].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, 5), [
    sales,
    movements,
    pendingPurchaseApprovals,
    pendingExpenseApprovals,
  ])

  const reviewUserAccessRequest = async (request: ApprovalRequest<UserAccessApprovalPayload>, approved: boolean) => {
    if (role !== 'OWNER') return
    if (approved) {
      setNotice('Staff requests created before backend accounts cannot be approved here. Create the account directly in Staff Management with an initial password.')
      return
    }
    await resolveApproval(request.id, 'Rejected').catch((error) => setNotice(error instanceof Error ? error.message : 'Could not reject request.'))
    setUserAccessRequests((current) => current.filter((item) => item.id !== request.id))
    setNotice(`${request.title} dismissed. Create staff directly in Staff Management.`)
  }

  const reviewPublicAccessRequest = async (request: AccessRequest, status: 'Approved' | 'Rejected') => {
    if (role !== 'OWNER') return
    try {
      await reviewAccessRequest(request.id, status)
      setPublicAccessRequests((current) => current.filter((item) => item.id !== request.id))
      if (status === 'Approved') {
        setNotice(`${request.name}'s request was approved. Create their account in Staff Management and assign an initial password.`)
        handleNavigation('Users')
      } else {
        setNotice(`${request.name}'s access request was rejected.`)
      }
    } catch (reviewError) {
      setNotice(reviewError instanceof Error ? reviewError.message : 'Could not review the access request.')
    }
  }

  const reviewSaleRefundRequest = async (request: ApprovalRequest<SaleRefundApprovalPayload>, approved: boolean) => {
    if (role !== 'OWNER') return
    if (approved) {
      try {
        await refundSale(request.payload.saleReference)
      } catch (error) {
        console.error('Could not approve the sale refund request.', error)
        setNotice(error instanceof Error ? error.message : 'Could not approve this refund request.')
        return
      }
    }
    await resolveApproval(request.id, approved ? 'Approved' : 'Rejected')
    setSaleRefundRequests((current) => current.filter((item) => item.id !== request.id))
    setNotice(`${request.title} ${approved ? 'approved' : 'rejected'}. Inventory was not adjusted.`)
  }

  const reviewBranchRequest = async (request: ApprovalRequest<BranchCreateApprovalPayload>, approved: boolean) => {
    if (role !== 'OWNER') return
    const { name, location } = request.payload
    if (approved) {
      if (branchDirectory.some((branch) => branch.name.toLowerCase() === name.toLowerCase())) {
        setNotice(`Cannot approve ${name}: a branch with that name already exists.`)
        return
      }
      await createApiBranch({ name, location, active: true }).catch((error) => {
        setNotice(error instanceof Error ? error.message : 'Could not approve branch request.')
        return
      })
    }
    await resolveApproval(request.id, approved ? 'Approved' : 'Rejected')
    setBranchRequests((current) => current.filter((item) => item.id !== request.id))
    setNotice(`${request.title} ${approved ? 'approved' : 'rejected'}.`)
  }

  const ownerStats = [
    { label: 'Total sales', value: formatETB(totalSales), icon: CircleDollarSign, tone: 'blue', note: 'Company-wide' },
    { label: 'Total profit', value: formatETB(totalProfit), icon: TrendingUp, tone: 'cyan', note: 'Sales less purchases and expenses' },
    { label: 'Total expenses', value: formatETB(totalExpenses), icon: Wallet, tone: 'cyan', note: 'All non-rejected expenses' },
    { label: 'Total branches', value: String(branchDirectory.length), icon: Building2, tone: 'blue', note: 'Across your company' },
    { label: 'Total employees', value: String(employees.length), icon: Users, tone: 'cyan', note: 'Registered accounts' },
    { label: 'Total medicines', value: String(catalogMedicines.length), icon: Pill, tone: 'blue', note: 'Central medicine catalog' },
    { label: 'Low-stock alerts', value: String(lowStockAlertCount), icon: Boxes, tone: 'amber', note: 'Across all branches' },
    { label: 'Expiring medicines', value: String(expiringMedicineCount), icon: CalendarDays, tone: 'danger', note: 'Within 90 days' },
  ]

  const handleNavigation = (label: string) => {
    const requiredPermission = label === 'Reports' && role === 'INVENTORY_STAFF'
      ? 'reports:inventory'
      : pagePermissions[label]
    const canAccessBranches = label === 'Branches' && (hasPermission(role, 'branches:manage') || hasPermission(role, 'branches:request'))
    if (requiredPermission && !hasPermission(role, requiredPermission) && !canAccessBranches) {
      setActiveItem('Access Denied')
      setMobileNavOpen(false)
      return
    }
    setActiveItem(label)
    setMobileNavOpen(false)
    if (label !== 'Dashboard' && label !== 'Branches' && label !== 'Users' && label !== 'My Profile' && label !== 'Medicines' && label !== 'Prescriptions' && label !== 'Dispensing' && label !== 'Customers' && label !== 'Inventory' && label !== 'Stock Receiving' && label !== 'Expiry Management' && label !== 'Purchases' && label !== 'Purchase Orders' && label !== 'Suppliers' && label !== 'Sales & POS' && label !== 'Sales History' && label !== 'Discount Authorization' && label !== 'Transfers' && label !== 'Expenses' && label !== 'Reports' && label !== 'Settings' && label !== 'Notifications' && label !== 'Access Denied') setNotice(`${label} is next in the Ömür workspace.`)
    else setNotice('')
  }
  const isNavigationActive = (label: string) => activeItem === label || (label === 'Inventory' && ['Stock Receiving', 'Expiry Management'].includes(activeItem)) || (label === 'Purchases' && activeItem === 'Purchase Orders') || (label === 'Sales & POS' && activeItem === 'Sales History')
  const openQuickAction = () => {
    if (role === 'OWNER') handleNavigation('Branches')
    else if (role === 'PHARMACIST') handleNavigation('Prescriptions')
    else if (role === 'INVENTORY_STAFF') handleNavigation('Stock Receiving')
    else if (hasPermission(role, 'users:manage')) handleNavigation('Users')
    else handleNavigation('Sales & POS')
  }
  const quickActionLabel = role === 'OWNER'
    ? 'Manage branches'
    : role === 'PHARMACIST'
      ? 'Review prescriptions'
      : role === 'INVENTORY_STAFF'
        ? 'Receive stock'
      : hasPermission(role, 'users:manage')
        ? 'Manage staff'
        : 'Open POS'
  const managerSidebarLabels: Record<string, string> = {
    Users: 'Employee Management',
    Medicines: 'Medicine',
    'Purchase Orders': 'Purchase Requests',
    'Sales & POS': 'Sales Monitoring',
    Transfers: 'Stock Transfers',
    Expenses: 'Expense Management',
  }
  const pharmacistSidebarLabels: Record<string, string> = {
    Medicines: 'Medicine',
    Prescriptions: 'Prescription Management',
    Dispensing: 'Medicine Dispensing',
    'Sales & POS': 'POS / Payments',
    Inventory: 'Stock Availability',
  }
  const getSidebarLabel = (label: string) => role === 'MANAGER'
    ? (managerSidebarLabels[label] ?? label)
    : role === 'PHARMACIST'
      ? (pharmacistSidebarLabels[label] ?? label)
      : label

  return (
    <main className="dashboard-app">
      <aside className={`dashboard-sidebar${mobileNavOpen ? ' dashboard-sidebar--open' : ''}`}>
        <a className="dashboard-brand" href="#dashboard" onClick={() => handleNavigation('Dashboard')}>
          <span className="dashboard-brand__mark"><Pill size={21} strokeWidth={2.5} /></span>
          <span>Ömür</span>
        </a>
        <p className="sidebar-caption">WORKSPACE</p>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {sidebarItems.filter(({ label }) => {
            if (label === 'Branches') return hasPermission(role, 'branches:manage') || hasPermission(role, 'branches:request')
            if (role === 'INVENTORY_STAFF' && label === 'Purchases') return false
            if (role === 'MANAGER' && ['Purchases', 'Suppliers', 'Stock Receiving'].includes(label)) return false
            if (role !== 'INVENTORY_STAFF' && role !== 'MANAGER' && ['Purchase Orders', 'Suppliers', 'Stock Receiving'].includes(label)) return false
            if (label === 'Reports') return hasPermission(role, role === 'INVENTORY_STAFF' ? 'reports:inventory' : 'reports:sales')
            return hasPermission(role, sidebarPermissions[label])
          }).map(({ label, icon: Icon }) => (
            <button
              className={`sidebar-link${isNavigationActive(label) ? ' sidebar-link--active' : ''}`}
              key={label}
              type="button"
              aria-current={isNavigationActive(label) ? 'page' : undefined}
              onClick={() => {
                if (label === 'Stock Receiving') setPurchaseReceivingId(undefined)
                handleNavigation(label)
              }}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{getSidebarLabel(label)}</span>
              {label === 'Inventory' && <span className="sidebar-count">{sidebarLowStockAlertCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className="sidebar-signout" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>

      {mobileNavOpen && <button className="dashboard-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <section className="dashboard-main">
        <header className={`dashboard-topbar${isInventoryStaffDashboard ? ' dashboard-topbar--inventory-staff' : ''}`}>
          <button className="mobile-menu-button" type="button" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} onClick={() => setMobileNavOpen(!mobileNavOpen)}>
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          {isInventoryStaffDashboard && <div className="inventory-staff-topbar-heading"><h1>Dashboard</h1><p>{inventoryDashboardDate}</p></div>}
          <label className="dashboard-search">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search anything..." aria-label="Search dashboard" />
            <kbd>⌘ K</kbd>
          </label>
          <div className="topbar-actions">
            <div className="notification-wrap">
              <button className="icon-action notification-action" type="button" aria-label="Notifications" onClick={() => { setNotificationsOpen(!notificationsOpen); if (!notificationsOpen) handleNavigation('Notifications') }}>
                <Bell size={18} /><i />
              </button>
              {notificationsOpen && <div className="notification-popover"><b>You’re all caught up</b><span>New alerts will appear here.</span></div>}
            </div>
            <button className="profile-chip" type="button" onClick={() => handleNavigation('My Profile')} title="Open profile">
              <span className="profile-avatar">{displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
              <span className="profile-copy"><b>{displayName}</b><small>{role.replaceAll('_', ' ')}</small></span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          {timeZoneError && <p className="dashboard-timezone-warning" role="alert">Could not load the organization timezone. Dates are being displayed in East Africa Time.</p>}
          {activeItem === 'Change Password' ? (
            <Suspense fallback={<p className="stock-loading">Loading password settings...</p>}><ChangePassword onBack={() => handleNavigation('My Profile')} /></Suspense>
          ) : activeItem === 'My Profile' ? (
            <Suspense fallback={<p className="stock-loading">Loading profile...</p>}><MyProfile onBack={() => handleNavigation('Dashboard')} onChangePassword={() => handleNavigation('Change Password')} /></Suspense>
          ) : activeItem === 'Users' ? (
            <Suspense fallback={<p className="stock-loading">Loading users...</p>}><UserManagement onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Access Denied' ? (
            <Suspense fallback={<p className="stock-loading">Loading access check...</p>}><AccessDenied onGoBack={() => handleNavigation('Dashboard')} onGoDashboard={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Notifications' ? (
            <Suspense fallback={<p className="stock-loading">Loading notifications...</p>}><NotificationsCenter onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Settings' ? (
            <Suspense fallback={<p className="stock-loading">Loading settings...</p>}><SettingsManagement onNavigateHome={() => handleNavigation('Dashboard')} onChangePassword={() => handleNavigation('Change Password')} /></Suspense>
          ) : activeItem === 'Reports' ? (
            role === 'INVENTORY_STAFF'
              ? <Suspense fallback={<p className="stock-loading">Loading stock report...</p>}><OwnerInventoryModule key="InventoryReports" initialSection="Stock Movement History" onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
              : <Suspense fallback={<p className="stock-loading">Loading reports...</p>}><ReportsAnalytics onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Expenses' ? (
            <Suspense fallback={<p className="stock-loading">Loading expenses...</p>}><ExpenseManagement onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Transfers' ? (
            <Suspense fallback={<p className="stock-loading">Loading stock transfers...</p>}><StockTransfers onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Branches' ? (
            <BranchManagement onNavigateHome={() => handleNavigation('Dashboard')} />
          ) : activeItem === 'Suppliers' ? (
            <Suspense fallback={<p className="stock-loading">Loading suppliers...</p>}><SupplierManagement onNavigateHome={() => handleNavigation('Dashboard')} onNavigatePurchases={() => handleNavigation('Purchase Orders')} /></Suspense>
          ) : activeItem === 'Returns' ? (
            <Suspense fallback={<p className="stock-loading">Loading authorized returns...</p>}><SalesHistory onNavigatePOS={() => handleNavigation('Sales & POS')} /></Suspense>
          ) : activeItem === 'Sales History' ? (
            <Suspense fallback={<p className="stock-loading">Loading sales history...</p>}><SalesHistory onNavigatePOS={() => handleNavigation('Sales & POS')} /></Suspense>
          ) : activeItem === 'Discount Authorization' ? (
            <Suspense fallback={<p className="stock-loading">Loading discount authorization...</p>}><SalesDiscountSettings onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Prescriptions' ? (
            <Suspense fallback={<p className="stock-loading">Loading prescriptions...</p>}><PharmacyWorkspace view="Prescriptions" onNavigateHome={() => handleNavigation('Dashboard')} onNavigate={handleNavigation} /></Suspense>
          ) : activeItem === 'Dispensing' ? (
            <Suspense fallback={<p className="stock-loading">Loading dispensing queue...</p>}><PharmacyWorkspace view="Dispensing" onNavigateHome={() => handleNavigation('Dashboard')} onNavigate={handleNavigation} /></Suspense>
          ) : activeItem === 'Customers' && hasPermission(role, 'customers:manage') ? (
            <Suspense fallback={<p className="stock-loading">Loading customers...</p>}><CashierCustomers onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Customers' ? (
            <Suspense fallback={<p className="stock-loading">Loading customer history...</p>}><PharmacyWorkspace view="Customers" onNavigateHome={() => handleNavigation('Dashboard')} onNavigate={handleNavigation} /></Suspense>
          ) : activeItem === 'Dashboard' && role === 'PHARMACIST' ? (
            <Suspense fallback={<p className="stock-loading">Loading pharmacy dashboard...</p>}><PharmacyWorkspace view="Dashboard" onNavigateHome={() => handleNavigation('Dashboard')} onNavigate={handleNavigation} /></Suspense>
          ) : activeItem === 'Dashboard' && role === 'INVENTORY_STAFF' ? (
            <Suspense fallback={<p className="stock-loading">Loading inventory dashboard...</p>}><InventoryStaffDashboard branch={branchDirectory.find((branch) => branch.id === user?.branchId)} branches={branchDirectory} batches={batches} catalog={catalogMedicines} purchases={purchases} movements={movements} transfers={transfers} onNavigate={handleNavigation} /></Suspense>
          ) : activeItem === 'Sales & POS' ? (
            <Suspense fallback={<p className="stock-loading">Opening point of sale...</p>}><SalesPOS onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Purchase Orders' ? (
            <Suspense fallback={<p className="stock-loading">Loading purchases...</p>}><PurchaseManagement onNavigateSuppliers={() => handleNavigation(role === 'INVENTORY_STAFF' ? 'Suppliers' : 'Purchases')} onNavigateReceiving={(purchase: PurchaseRecord) => { setPurchaseReceivingId(purchase.id); setActiveItem('Stock Receiving'); setMobileNavOpen(false); setNotice('') }} /></Suspense>
          ) : activeItem === 'Purchases' ? (
            <Suspense fallback={<p className="stock-loading">Loading supplier workspace...</p>}><SupplierManagement onNavigateHome={() => handleNavigation('Dashboard')} onNavigatePurchases={() => handleNavigation('Purchase Orders')} /></Suspense>
          ) : activeItem === 'Stock Receiving' && role === 'INVENTORY_STAFF' ? (
            <Suspense fallback={<p className="stock-loading">Loading stock receiving...</p>}><StockReceiving key={purchaseReceivingId ?? 'manual'} purchaseId={purchaseReceivingId} onNavigateBack={() => handleNavigation(purchaseReceivingId === undefined ? 'Inventory' : 'Purchase Orders')} /></Suspense>
          ) : activeItem === 'Expiry Management' ? (
            <Suspense fallback={<p className="stock-loading">Loading inventory module...</p>}><OwnerInventoryModule key="Expiry Management" initialSection="Expiry Management" onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Stock Receiving' ? (
            <Suspense fallback={<p className="stock-loading">Loading inventory module...</p>}><OwnerInventoryModule key="Stock Receiving" initialSection="Stock Receiving" onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Inventory' ? (
            <Suspense fallback={<p className="stock-loading">Loading inventory module...</p>}><OwnerInventoryModule key="Inventory" initialSection="Inventory Overview" onNavigateHome={() => handleNavigation('Dashboard')} /></Suspense>
          ) : activeItem === 'Medicines' ? (
            <MedicineManagement onNavigateHome={() => handleNavigation('Dashboard')} />
          ) : (
            <>
          <div className="dashboard-heading-row">
            <div>
              <div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Dashboard</b></div>
              <h1>Good morning, {displayName.split(' ')[0]} <span className="greeting-sun">✦</span></h1>
              <p className="dashboard-subtitle">{role === 'OWNER' ? 'Company-wide performance, operations, and approvals at a glance.' : role === 'PHARMACIST' ? 'Prescription, dispensing, and medicine safety at your branch.' : 'Branch performance, stock, and team activity at a glance.'}</p>
            </div>
            <div className="dashboard-heading-actions">
              <button className="date-button" type="button" onClick={() => setPeriod(period === 'This month' ? 'Last month' : 'This month')}><CalendarDays size={15} /> {period} <ChevronDown size={14} /></button>
              <button className="quick-action" type="button" onClick={openQuickAction}><span>+</span> {quickActionLabel}</button>
            </div>
          </div>

          {notice && <div className="dashboard-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14} /></button></div>}
          {query && <div className="search-feedback" role="status">Showing dashboard matches for <b>“{query}”</b></div>}

          {role === 'OWNER' ? <>
          <section className="stats-grid" aria-label="Business summary">
            {ownerStats.map(({ label, value, icon: Icon, tone, note }) => (
              <article className={`stat-card stat-card--${tone}`} key={label}>
                <div className="stat-card__top"><span className={`stat-icon stat-icon--${tone}`}><Icon size={18} /></span><span className="stat-more">•••</span></div>
                <p className="stat-label">{label}</p>
                <div className="stat-value-row"><strong>{value}</strong></div>
                <small className="stat-note">{note}</small>
              </article>
            ))}
          </section>

          <section className="analytics-grid" aria-label="Sales and branch analytics">
            <article className="panel sales-panel">
              <div className="sales-overview-heading">
                <div className="sales-overview-title">
                  <div><h2>Sales overview</h2><p>{salesDateRange ? `${formatDateOnly(salesDateRange.start)} – ${formatDateOnly(salesDateRange.end)}` : 'Choose a valid date range'}</p></div>
                  <div className="chart-legend"><span><i className="legend-dot legend-dot--sales" /> Sales</span><span><i className="legend-dot legend-dot--purchases" /> Purchases</span></div>
                </div>
                <div className="sales-period-controls">
                  <label><CalendarDays size={13} /><select aria-label="Sales overview date range" value={salesPeriod} onChange={(event) => {
                    const nextPeriod = salesOverviewPeriods.find((option) => option === event.target.value)
                    if (!nextPeriod) return
                    setSalesPeriod(nextPeriod)
                    if (nextPeriod === 'Custom Date Range') {
                      setCustomStartDate((current) => current || `${todayIso.slice(0, 7)}-01`)
                      setCustomEndDate((current) => current || todayIso)
                    }
                  }}>
                    {salesOverviewPeriods.map((option) => <option key={option}>{option}</option>)}
                  </select><ChevronDown size={12} /></label>
                  {salesPeriod === 'Custom Date Range' && <div className="sales-custom-dates">
                    <label>From<input type="date" aria-label="Sales range start date" value={customStartDate} max={customEndDate || undefined} onChange={(event) => setCustomStartDate(event.target.value)} /></label>
                    <label>To<input type="date" aria-label="Sales range end date" value={customEndDate} min={customStartDate || undefined} onChange={(event) => setCustomEndDate(event.target.value)} /></label>
                  </div>}
                </div>
                {salesPeriod === 'Custom Date Range' && !salesDateRange && <p className="sales-range-error" role="alert">Select a valid start and end date.</p>}
              </div>
              <div className="sales-period-totals" aria-label="Selected period totals">
                <div><span>Sales</span><strong>{formatETB(salesOverview.salesTotal)}</strong></div>
                <div><span>Purchases</span><strong>{formatETB(salesOverview.purchaseTotal)}</strong></div>
              </div>
              <div className="sales-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesOverview.points} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#365B3D" stopOpacity={0.2} /><stop offset="95%" stopColor="#365B3D" stopOpacity={0.01} /></linearGradient>
                      <linearGradient id="purchaseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#20A84B" stopOpacity={0.16} /><stop offset="95%" stopColor="#20A84B" stopOpacity={0.01} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke="#ECEFF5" strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8C9CBF', fontSize: 7.5 }} dy={8} minTickGap={18} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8C9CBF', fontSize: 7.5 }} tickFormatter={(value: number) => formatETB(value, 0)} />
                    <Tooltip labelFormatter={(label) => salesOverview.points.find((point) => point.label === String(label))?.tooltipLabel ?? String(label)} formatter={(value, name) => [formatETB(Number(value)), name === 'sales' ? 'Sales' : 'Purchases']} contentStyle={{ border: '1px solid #E7EAF2', borderRadius: 8, fontSize: 7.5, boxShadow: '0 8px 24px rgba(28, 39, 63, 0.1)' }} />
                    <Area type="monotone" dataKey="purchases" stroke="#20A84B" strokeWidth={2} fill="url(#purchaseFill)" />
                    <Area type="monotone" dataKey="sales" stroke="#365B3D" strokeWidth={2.5} fill="url(#salesFill)" activeDot={{ r: 4, strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-footnote"><span><ArrowUpRight size={14} /> {salesOverview.points.length}</span> chart periods · completed records only</div>
            </article>

            <article className="panel branch-panel">
              <div className="panel-heading"><div><h2>Branch performance</h2><p>{branchData.length} company branches · completed sales</p></div></div>
              <div className="branch-chart-wrap">
                <div className="branch-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={branchData} dataKey="amount" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>{branchData.map((branch) => <Cell key={branch.id} fill={branch.color} />)}</Pie></PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center"><strong>{formatETB(totalSales, 0)}</strong><span>Company sales</span></div>
                </div>
                <ul className="branch-legend">{branchData.map((branch) => <li key={branch.id}><span><i style={{ backgroundColor: branch.color }} /><span className="branch-legend-details"><b>{branch.name}</b><small>{formatETB(branch.amount)}</small></span></span><b>{branch.value.toFixed(1)}%</b></li>)}</ul>
              </div>
              <button className="panel-link" type="button" onClick={() => handleNavigation('Reports')}>View details <ArrowRight size={14} /></button>
            </article>
          </section>

          <section className="owner-overview-grid" aria-label="Owner actions and company activity">
            <article className="owner-overview-panel">
              <div className="owner-overview-heading"><div><h2>Alerts &amp; approvals</h2><p>Company-wide items that need attention</p></div><span className="owner-overview-badge">{lowStockAlertCount + expiringMedicineCount + pendingPurchaseApprovals.length + pendingExpenseApprovals.length + pendingTransferApprovals.length + userAccessRequests.length + publicAccessRequests.length + branchRequests.length + saleRefundRequests.length}</span></div>
              <div className="owner-alert-list">
                <button type="button" onClick={() => handleNavigation('Inventory')}><span><Boxes size={15} />Low-stock medicines</span><b>{lowStockAlertCount}</b><ArrowRight size={14} /></button>
                <button type="button" onClick={() => handleNavigation('Expiry Management')}><span><CalendarDays size={15} />Expiring within 90 days</span><b>{expiringMedicineCount}</b><ArrowRight size={14} /></button>
              </div>
              {role === 'OWNER' && <div className="owner-approval-list">
                {branchRequests.map((request) => <div className="owner-user-request" key={request.id}><div><b>{request.title}</b><small>{request.description} · Requested by {request.requester}</small></div><button type="button" aria-label={`Reject ${request.title}`} onClick={() => reviewBranchRequest(request, false)}>Reject</button><button type="button" aria-label={`Approve ${request.title}`} onClick={() => reviewBranchRequest(request, true)}>Approve</button></div>)}
                {userAccessRequests.map((request) => <div className="owner-user-request" key={request.id}><div><b>{request.title}</b><small>{request.description} · Requested by {request.requester}</small></div><button type="button" onClick={() => { reviewUserAccessRequest(request, false); handleNavigation('Users') }}>Dismiss &amp; open Staff Management</button></div>)}
                {publicAccessRequests.map((request) => <div className="owner-user-request" key={request.id}><div><b>{request.name} · {request.requestedRole.replaceAll('_', ' ')}</b><small>{request.email}{request.requestedBranch ? ` · ${request.requestedBranch}` : ''}</small></div><button type="button" aria-label={`Reject access request from ${request.name}`} onClick={() => reviewPublicAccessRequest(request, 'Rejected')}>Reject</button><button type="button" aria-label={`Approve access request from ${request.name}`} onClick={() => reviewPublicAccessRequest(request, 'Approved')}>Approve &amp; open Users</button></div>)}
                {saleRefundRequests.map((request) => <div className="owner-user-request" key={request.id}><div><b>{request.title}</b><small>{request.payload.reason} · Requested by {request.requester}</small></div><button type="button" aria-label={`Reject ${request.title}`} onClick={() => reviewSaleRefundRequest(request, false)}>Reject</button><button type="button" aria-label={`Approve ${request.title}`} onClick={() => reviewSaleRefundRequest(request, true)}>Approve</button></div>)}
                {[
                  { label: 'Branch creation requests', count: branchRequests.length, target: 'Branches' },
                  { label: 'Purchase requests', count: pendingPurchaseApprovals.length, target: 'Purchase Orders' },
                  { label: 'Expense requests', count: pendingExpenseApprovals.length, target: 'Expenses' },
                  { label: 'Stock transfers', count: pendingTransferApprovals.length, target: 'Transfers' },
                  { label: 'Public access requests', count: publicAccessRequests.length, target: 'Users' },
                  { label: 'Refund requests', count: saleRefundRequests.length, target: 'Sales History' },
                ].map((item) => <button key={item.label} type="button" onClick={() => handleNavigation(item.target)}><span>{item.label}</span><b>{item.count} pending</b><ArrowRight size={14} /></button>)}
              </div>}
            </article>
            <article className="owner-overview-panel">
              <div className="owner-overview-heading"><div><h2>Recent company activity</h2><p>Latest sales and operational changes</p></div><button type="button" onClick={() => handleNavigation('Reports')}>View reports <ArrowRight size={13} /></button></div>
              <ul className="owner-activity-list">
                {recentActivities.map((activity) => <li key={activity.id}><span className="owner-activity-dot" /><div><b>{activity.title}</b><small>{activity.detail}</small></div><time>{formatTimestamp(activity.date, timeZone, { month: 'short', day: 'numeric' })}</time></li>)}
                {recentActivities.length === 0 && <li className="owner-activity-empty">No company activity has been recorded yet.</li>}
              </ul>
            </article>
          </section>

          <footer className="dashboard-footer"><span>© 2025 Ömür Systems</span><span>Last updated just now</span></footer>
          </> : <BranchManagerDashboard
            role={role}
            branch={branchDirectory.find((branch) => branch.id === user?.branchId)}
            sales={sales}
            batches={batches}
            catalog={catalogMedicines}
            purchases={purchases}
            expenses={expenses}
            employees={employees}
            movements={movements}
            transfers={transfers}
            onNavigate={handleNavigation}
          />}
            </>
          )}
        </div>
      </section>
    </main>
  )
}

export default Dashboard
