import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Check, ChevronDown, CircleCheck, CircleDollarSign, Clock3, Pencil, Plus, ReceiptText, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import './ExpenseManagement.css'
import { useAuth } from '../../context/AuthContext.tsx'
import { useCompanyBranches } from '../../hooks/useCompanyBranches.ts'
import { formatETB } from '../../utils/currency.ts'
import type { ExpenseRecord } from '../../storage/companyExpenses.ts'
import { createExpense, deleteExpense, listExpenses, updateExpense, updateExpenseStatus as updateExpenseStatusApi, type ApiExpense } from '../../api/finance.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { addCalendarDays, dateKeyInTimeZone, formatDateOnly } from '../../utils/dateTime.ts'

type ExpenseView = ExpenseRecord & { apiId: string }

const dateFromToday = (days: number, timeZone: string) => addCalendarDays(dateKeyInTimeZone(new Date(), timeZone), days)

const categories = ['Utilities', 'Maintenance', 'Training', 'Transport', 'Supplies', 'Other']
const displayDate = (date: string) => formatDateOnly(date)

const money = (amount: number) => formatETB(amount)

function ExpenseManagement({ onNavigateHome }: { onNavigateHome: () => void }) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const isBranchManager = user?.role === 'MANAGER'
  const companyBranches = useCompanyBranches()
  const branchName = user?.branchName ?? companyBranches.find((item) => item.id === user?.branchId)?.name ?? null
  const branches = isOwner ? companyBranches.map((item) => item.name) : branchName ? [branchName] : []
  const [expenses, setExpenses] = useState<ExpenseView[]>([])
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState(categories[0])
  const [branch, setBranch] = useState(branches[0])
  const [date, setDate] = useState(dateFromToday(0, timeZone))
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    listExpenses()
      .then((records: ApiExpense[]) => {
        if (!active) return
        setExpenses(records.map((expense, index) => ({
          id: index + 1,
          apiId: expense.id,
          title: expense.title,
          category: expense.category,
          branch: expense.branch,
          branchId: expense.branchId,
          date: expense.date,
          amount: expense.amount,
          status: expense.status,
        })))
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load expenses.'))
    return () => { active = false }
  }, [])

  const visibleExpenses = isOwner
    ? expenses
    : isBranchManager
      ? expenses.filter((expense) => expense.branchId === user?.branchId || (!expense.branchId && expense.branch === branchName))
      : []
  const paidTotal = visibleExpenses.filter((expense) => expense.status === 'Paid').reduce((sum, expense) => sum + expense.amount, 0)
  const pendingCount = visibleExpenses.filter((expense) => expense.status === 'Awaiting approval').length
  const approvalTotal = visibleExpenses.filter((expense) => expense.status === 'Awaiting approval').reduce((sum, expense) => sum + expense.amount, 0)
  const recordedTotal = visibleExpenses.filter((expense) => expense.status !== 'Rejected').reduce((sum, expense) => sum + expense.amount, 0)
  const filteredExpenses = visibleExpenses.filter((expense) => {
    const matchesQuery = `${expense.title} ${expense.category} ${expense.branch}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesCategory = categoryFilter === 'All categories' || expense.category === categoryFilter
    const matchesStatus = statusFilter === 'All statuses' || expense.status === statusFilter
    return matchesQuery && matchesCategory && matchesStatus
  })

  const openNewExpense = () => {
    setEditingId(null)
    setTitle('')
    setCategory(categories[0])
    setBranch(branchName ?? branches[0] ?? '')
    setDate(dateFromToday(0, timeZone))
    setAmount('')
    setError('')
    setIsEditorOpen(true)
  }

  const openEditExpense = (expense: ExpenseRecord) => {
    setEditingId(expense.id)
    setTitle(expense.title)
    setCategory(expense.category)
    setBranch(expense.branch)
    setDate(expense.date)
    setAmount(String(expense.amount))
    setError('')
    setIsEditorOpen(true)
  }

  const closeEditor = () => {
    setIsEditorOpen(false)
    setEditingId(null)
    setError('')
  }

  const refreshExpenses = async () => {
    const records = await listExpenses()
    setExpenses(records.map((expense, index) => ({
      id: index + 1,
      apiId: expense.id,
      title: expense.title,
      category: expense.category,
      branch: expense.branch,
      branchId: expense.branchId,
      date: expense.date,
      amount: expense.amount,
      status: expense.status,
    })))
  }

  const saveExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsedAmount = Number(amount)
    if (!title.trim() || !date || amount === '') {
      setError('Complete the title, date, and amount.')
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError('Amount must be zero or a positive number.')
      return
    }
    const branchId = isBranchManager
      ? user?.branchId
      : companyBranches.find((item) => item.name === branch)?.id
    if (!branchId) {
      setError('The selected branch could not be resolved.')
      return
    }
    try {
      if (editingId !== null) {
        const existing = expenses.find((item) => item.id === editingId)
        if (!existing) throw new Error('This expense is no longer available.')
        await updateExpense(existing.apiId, {
          title: title.trim(),
          category,
          branchId,
          date,
          amount: parsedAmount,
        })
        setMessage(`${title.trim()} has been updated.`)
      } else {
        await createExpense({
          title: title.trim(),
          category,
          branchId,
          date,
          amount: parsedAmount,
        })
        setMessage(`${title.trim()} was submitted for Owner approval.`)
      }
      await refreshExpenses()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this expense.')
      return
    }
    closeEditor()
  }

  const updateExpenseStatus = async (expense: ExpenseView, status: ExpenseRecord['status']) => {
    if (status !== 'Pending' && status !== 'Paid' && status !== 'Rejected') return
    try {
      await updateExpenseStatusApi(expense.apiId, status)
      await refreshExpenses()
      setMessage(`${expense.title} ${status === 'Pending' ? 'approved and awaiting payment' : status === 'Rejected' ? 'rejected' : 'marked as paid'}.`)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Could not update this expense.')
    }
  }

  return (
    <section className="expense-page" aria-labelledby="expense-page-heading">
      <div className="expense-heading-row"><div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Expense Management</b></div><h1 id="expense-page-heading">{isBranchManager ? 'Branch Expenses' : 'Expense Management'}</h1><p>{isBranchManager ? `Record expenses for ${branchName}; the Owner approves requests.` : 'Track operational costs, payments, and branch expenses.'}</p></div><button className="expense-add-button" type="button" onClick={openNewExpense}><Plus size={15} /> Add expense</button></div>

      {message && <div className="expense-feedback" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={14} /></button></div>}

      <section className="expense-summary" aria-label="Expense summary"><article><span className="expense-summary-icon expense-summary-icon--paid"><CircleCheck size={17} /></span><div><small>Paid expenses</small><strong>{money(paidTotal)}</strong></div><span className="expense-summary-note">Completed payments</span></article><article><span className="expense-summary-icon expense-summary-icon--pending"><Clock3 size={17} /></span><div><small>Awaiting Owner approval</small><strong>{money(approvalTotal)}</strong></div><span className="expense-summary-note">{pendingCount} requests</span></article><article><span className="expense-summary-icon expense-summary-icon--total"><CircleDollarSign size={17} /></span><div><small>Total recorded</small><strong>{money(recordedTotal)}</strong></div><span className="expense-summary-note">Excludes rejected requests</span></article></section>

      <section className="expense-table-panel" aria-label="Expense register">      <div className="expense-table-heading"><div><h2>Expense register</h2><p>{filteredExpenses.length} of {visibleExpenses.length} expenses</p></div><div className="expense-controls"><label className="expense-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search expenses" aria-label="Search expenses" /></label><label className="expense-filter"><ReceiptText size={13} /><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category"><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={12} /></label><label className="expense-filter"><SlidersHorizontal size={13} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by expense status"><option>All statuses</option><option>Awaiting approval</option><option>Pending</option><option>Paid</option><option>Rejected</option></select><ChevronDown size={12} /></label></div></div>
        <div className="expense-table-scroll"><table className="expense-table"><thead><tr><th scope="col">Expense</th><th scope="col">Category</th><th scope="col">Branch</th><th scope="col">Date</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col" className="expense-actions-heading">Actions</th></tr></thead><tbody>{filteredExpenses.map((expense) => <tr key={expense.id}><td><span className="expense-name"><span><ReceiptText size={14} /></span><b>{expense.title}</b></span></td><td><span className="expense-category">{expense.category}</span></td><td>{expense.branch}</td><td><span className="expense-date"><CalendarDays size={12} />{displayDate(expense.date)}</span></td><td className="expense-amount">{money(expense.amount)}</td><td><span className={`expense-status expense-status--${expense.status.toLowerCase().replaceAll(' ', '-')}`}><i />{expense.status}</span></td><td><div className="expense-row-actions">{isOwner && expense.status === 'Awaiting approval' && <><button type="button" className="expense-icon-button expense-icon-button--edit" aria-label={`Approve ${expense.title}`} title="Approve request" onClick={() => updateExpenseStatus(expense, 'Pending')}><Check size={13} /></button><button type="button" className="expense-icon-button expense-icon-button--delete" aria-label={`Reject ${expense.title}`} title="Reject request" onClick={() => updateExpenseStatus(expense, 'Rejected')}><X size={13} /></button></>}{(isOwner || expense.status === 'Awaiting approval') && <button type="button" className="expense-icon-button expense-icon-button--edit" aria-label={`Edit ${expense.title}`} onClick={() => openEditExpense(expense)}><Pencil size={13} /></button>}{isOwner && <button type="button" className="expense-icon-button expense-icon-button--delete" aria-label={`Delete ${expense.title}`} onClick={() => setPendingDelete(expense.id)}><Trash2 size={13} /></button>}{isOwner && expense.status === 'Pending' && <button type="button" className="expense-icon-button expense-icon-button--edit" aria-label={`Mark ${expense.title} as paid`} title="Mark paid" onClick={() => updateExpenseStatus(expense, 'Paid')}><CircleCheck size={13} /></button>}</div></td></tr>)}{filteredExpenses.length === 0 && <tr><td className="expense-empty" colSpan={7}>No expenses match these filters.</td></tr>}</tbody></table></div>
        <footer className="expense-table-footer"><span>Showing <b>{filteredExpenses.length}</b> of <b>{visibleExpenses.length}</b> expenses</span><button type="button" onClick={onNavigateHome}>Back to dashboard</button></footer>
      </section>

      {pendingDelete !== null && <div className="expense-modal-backdrop" role="presentation"><section className="expense-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="expense-delete-title"><span className="expense-confirm-icon"><Trash2 size={20} /></span><h2 id="expense-delete-title">Delete expense?</h2><p>This expense record will be removed from the register.</p><div className="expense-modal-actions"><button type="button" className="expense-cancel-button" onClick={() => setPendingDelete(null)}>Cancel</button><button type="button" className="expense-delete-confirm" onClick={async () => { const deleted = expenses.find((item) => item.id === pendingDelete); if (!deleted) return; try { await deleteExpense(deleted.apiId); await refreshExpenses(); setPendingDelete(null); setMessage(deleted.title + ' removed.') } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this expense.') } }}>Delete</button></div></section></div>}

      {isEditorOpen && createPortal(<div className="expense-modal-backdrop" role="presentation"><section className="expense-editor-modal" role="dialog" aria-modal="true" aria-labelledby="expense-editor-title"><header><span className="expense-editor-icon"><ReceiptText size={18} /></span><div><h2 id="expense-editor-title">{editingId !== null ? 'Edit expense' : 'Add expense'}</h2><p>{editingId === null ? 'New expenses must be approved by the Owner.' : 'Update the expense details.'}</p></div><button type="button" className="expense-modal-close" aria-label="Close dialog" onClick={closeEditor}><X size={18} /></button></header><form onSubmit={saveExpense}><label htmlFor="expense-title">Expense title</label><input id="expense-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Office supplies" autoFocus /><div className="expense-form-grid"><div><label htmlFor="expense-category">Category</label><select id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></div><div><label htmlFor="expense-branch">{isBranchManager ? 'Assigned branch' : 'Branch'}</label>{isBranchManager ? <input id="expense-branch" value={branchName ?? ''} readOnly /> : <select id="expense-branch" value={branch} onChange={(event) => setBranch(event.target.value)}>{branches.map((item) => <option key={item}>{item}</option>)}</select>}</div></div>      <div className="expense-form-grid"><div><label htmlFor="expense-date">Date</label><input id="expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div><div><label htmlFor="expense-amount">Amount (ETB)</label><input id="expense-amount" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></div></div>{error && <p className="expense-form-error" role="alert">{error}</p>}<div className="expense-modal-actions"><button type="button" className="expense-cancel-button" onClick={closeEditor}>Cancel</button><button type="submit" className="expense-save-button"><Check size={14} />{editingId !== null ? 'Save changes' : 'Submit for approval'}</button></div></form></section></div>, document.body)}
    </section>
  )
}

export default ExpenseManagement
