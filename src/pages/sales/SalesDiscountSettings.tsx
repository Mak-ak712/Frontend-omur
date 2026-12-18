import { useEffect, useState, type FormEvent } from 'react'
import { Check, Percent } from 'lucide-react'
import { getPharmacistDiscountLimitApi, savePharmacistDiscountLimitApi } from '../../api/sales.ts'
import './SalesDiscountSettings.css'

function SalesDiscountSettings({ onNavigateHome }: { onNavigateHome: () => void }) {
  const [limit, setLimit] = useState('0')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPharmacistDiscountLimitApi()
      .then((percent) => { if (active) setLimit(String(percent)) })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load the discount limit.'))
    return () => { active = false }
  }, [])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(limit)
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      setError('Enter a percentage from 0 to 100.')
      return
    }
    try {
      await savePharmacistDiscountLimitApi(value)
      setMessage(`Pharmacist discount limit saved at ${value}%.`)
      setError('')
    } catch (saveError) {
      console.error('Could not save the pharmacist discount limit.', saveError)
      setError(saveError instanceof Error ? saveError.message : 'Could not save the discount limit.')
    }
  }

  return (
    <section className="sales-discount-page" aria-labelledby="sales-discount-title">
      <header><div><div className="breadcrumbs"><span>Sales</span><span>/</span><b>Discount authorization</b></div><h1 id="sales-discount-title">Pharmacist discount authorization</h1><p>Set the maximum discount a pharmacist may apply to an individual sale. A zero limit disables pharmacist discounts.</p></div><button type="button" onClick={onNavigateHome}>Back to dashboard</button></header>
      {message && <p className="sales-discount-feedback" role="status">{message}</p>}
      {error && <p className="sales-discount-error" role="alert">{error}</p>}
      <form onSubmit={save}>
        <div className="sales-discount-icon"><Percent size={18} /></div>
        <div className="sales-discount-copy"><label htmlFor="pharmacist-discount-limit">Maximum pharmacist discount</label><p>Applies to pharmacists across your workspace. Pharmacists cannot exceed this limit at checkout.</p></div>
        <div className="sales-discount-input"><input id="pharmacist-discount-limit" type="number" min="0" max="100" step="0.5" value={limit} onChange={(event) => setLimit(event.target.value)} /><span>%</span></div>
        <button type="submit"><Check size={14} /> Save limit</button>
      </form>
      <footer>The limit is saved to your workspace and enforced at checkout.</footer>
    </section>
  )
}

export default SalesDiscountSettings
