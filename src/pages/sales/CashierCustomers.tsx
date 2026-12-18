import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Search, UserRound, UserRoundPlus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { createCustomer, listCustomers, type ApiCustomer } from '../../api/sales.ts'
import './CashierCustomers.css'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { formatTimestamp } from '../../utils/dateTime.ts'

function CashierCustomers({ onNavigateHome }: { onNavigateHome: () => void }) {
  const { user, branchName } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const branchId = user?.branchId ?? 'main'
  const [customers, setCustomers] = useState<ApiCustomer[]>([])
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listCustomers()
      .then((records) => {
        if (active) setCustomers(records.filter((customer) => customer.branchId === branchId))
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load customers.')
      })
    return () => { active = false }
  }, [branchId])

  const filteredCustomers = useMemo(() => customers.filter((customer) =>
    `${customer.name} ${customer.phone}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [customers, query])

  const addCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      await createCustomer({ branchId, name: name.trim(), phone: phone.trim() })
      setCustomers(await listCustomers().then((records) => records.filter((customer) => customer.branchId === branchId)))
      setName('')
      setPhone('')
      setError('')
      setNotice('Customer registered for this branch.')
    } catch (saveError) {
      console.error('Could not register the customer.', saveError)
      setNotice('')
      setError(saveError instanceof Error ? saveError.message : 'Could not save this customer. Please try again.')
    }
  }

  return (
    <section className="cashier-customers" aria-labelledby="cashier-customers-title">
      <header className="cashier-customers-heading">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Customers</b></div><h1 id="cashier-customers-title">Customers</h1><p>Register customers and look up their basic contact details at {branchName ?? 'your branch'}.</p></div>
        <button type="button" onClick={onNavigateHome}>Back to dashboard</button>
      </header>
      {notice && <p className="cashier-customers-feedback" role="status">{notice}</p>}
      {error && <p className="cashier-customers-error" role="alert">{error}</p>}

      <div className="cashier-customers-grid">
        <form className="cashier-customer-form" onSubmit={addCustomer}>
          <div className="cashier-customer-form-icon"><UserRoundPlus size={18} /></div>
          <h2>Register a customer</h2>
          <p>Only basic name and phone details are stored in the branch customer list.</p>
          <label htmlFor="cashier-customer-name">Full name</label>
          <input id="cashier-customer-name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Customer name" />
          <label htmlFor="cashier-customer-phone">Phone number</label>
          <input id="cashier-customer-phone" required maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Phone number" />
          <button type="submit">Save customer</button>
        </form>

        <section className="cashier-customer-list-panel" aria-label="Branch customer directory">
          <header><div><h2>Branch customers</h2><p>{customers.length} registered</p></div><label><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or phone" aria-label="Search customers" /></label></header>
          {filteredCustomers.length ? <div className="cashier-customer-list">{filteredCustomers.map((customer) => <article key={customer.id}>
            <span className="cashier-customer-avatar"><UserRound size={16} /></span>
            <span><b>{customer.name}</b><small>{customer.phone}</small></span>
            <time dateTime={customer.createdAt}>{formatTimestamp(customer.createdAt, timeZone, { dateStyle: 'medium' })}</time>
          </article>)}</div> : <p className="cashier-customers-empty">{query ? 'No customers match your search.' : 'No customers registered at this branch yet.'}</p>}
        </section>
      </div>
    </section>
  )
}

export default CashierCustomers
