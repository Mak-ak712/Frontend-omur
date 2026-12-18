import { ArrowLeft, House, LockKeyhole, ShieldAlert } from 'lucide-react'
import './AccessDenied.css'

interface AccessDeniedProps {
  onGoBack: () => void
  onGoDashboard: () => void
}

function AccessDenied({ onGoBack, onGoDashboard }: AccessDeniedProps) {
  return (
    <main className="access-denied-page">
      <section className="access-denied-card" aria-labelledby="access-denied-title">
        <div className="access-denied-brand"><span className="access-denied-brand-mark"><ShieldAlert size={19} /></span><span>Ömür</span></div>

        <div className="access-denied-body">
          <div className="access-denied-illustration" aria-hidden="true">
            <div className="access-denied-glow" />
            <div className="access-denied-shield">
              <div className="access-denied-shield-inner"><LockKeyhole size={43} strokeWidth={1.8} /></div>
            </div>
            <div className="access-denied-ring access-denied-ring--one" />
            <div className="access-denied-ring access-denied-ring--two" />
          </div>

          <p className="access-denied-code">403 · FORBIDDEN</p>
          <h1 id="access-denied-title">Access Denied</h1>
          <p className="access-denied-message">You do not have permission to access this page.<br />Please contact your administrator if you believe this is an error.</p>

          <div className="access-denied-actions">
            <button type="button" className="access-denied-back" onClick={onGoBack}><ArrowLeft size={15} /> Go back</button>
            <button type="button" className="access-denied-dashboard" onClick={onGoDashboard}><House size={15} /> Go to dashboard</button>
          </div>
        </div>

        <footer className="access-denied-footer"><span>© 2025 Ömür Systems</span><span>Secure pharmacy workspace</span></footer>
      </section>
    </main>
  )
}

export default AccessDenied
