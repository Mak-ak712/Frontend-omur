import { ArrowLeft, House, Pill } from 'lucide-react'
import './PageNotFound.css'

export default function PageNotFound({ onBack, onDashboard }: { onBack: () => void; onDashboard: () => void }) {
  return <main className="not-found-page"><section className="not-found-card" aria-labelledby="not-found-title"><header><span><Pill size={18}/></span><b>Ömür</b></header><div className="not-found-body"><div className="not-found-art" aria-hidden="true"><div className="not-found-pill"><i/><i/></div><b>404</b><span>PAGE NOT FOUND</span></div><h1 id="not-found-title">Page Not Found</h1><p>The page you are looking for does not exist or may have been moved.</p><div><button type="button" onClick={onBack}><ArrowLeft size={14}/>Go back</button><button type="button" className="not-found-primary" onClick={onDashboard}><House size={14}/>Go to dashboard</button></div></div><footer><span>© 2025 Ömür Systems</span><span>Secure pharmacy workspace</span></footer></section></main>
}
