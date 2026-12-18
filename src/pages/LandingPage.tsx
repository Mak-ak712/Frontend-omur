import { useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Cross,
  ClipboardList,
  Menu,
  PackageCheck,
  Pill,
  Play,
  ReceiptText,
  ShoppingCart,
  ShieldCheck,
  Store,
  UserRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import './LandingPage.css'

const navigation = [
  { label: 'Home', href: '#home' },
  { label: 'About Us', href: '#about' },
  { label: 'Features', href: '#features' },
  { label: 'Medicines', href: '#medicines' },
  { label: 'Contact', href: '#contact' },
]

const featureHighlights = [
  { label: <>Multi-Branch<br />Management</>, icon: Store },
  { label: <>Real-Time Inventory<br />Tracking</>, icon: Boxes },
  { label: <>Reports &amp;<br />Analytics</>, icon: ChartNoAxesCombined },
  { label: <>Secure Role-Based<br />Access</>, icon: ShieldCheck },
]

const featureDetails = [
  {
    title: 'Multi-branch management',
    description: 'Manage branch records and give Owners and Managers the right view of activity across their locations.',
    icon: Store,
  },
  {
    title: 'Medicine catalog',
    description: 'Maintain medicine names, categories, prices, reorder levels, and product information in one catalog.',
    icon: Pill,
  },
  {
    title: 'Inventory and batch tracking',
    description: 'Record stock by branch and batch, including receipts, adjustments, and movement history.',
    icon: Boxes,
  },
  {
    title: 'Expiry and low-stock review',
    description: 'Use expiry and stock-level views to spot items that may need follow-up or replenishment.',
    icon: CalendarClock,
  },
  {
    title: 'Purchasing and suppliers',
    description: 'Organize supplier details and purchase orders, then record deliveries as received stock.',
    icon: ShoppingCart,
  },
  {
    title: 'Branch stock transfers',
    description: 'Request, approve, and track stock transfers between branches with recorded movements.',
    icon: ArrowRightLeft,
  },
  {
    title: 'Point-of-sale and discounts',
    description: 'Record sales, apply configured discounts, and review transaction history.',
    icon: ReceiptText,
  },
  {
    title: 'Customer and expense records',
    description: 'Keep customer records and branch expenses organized alongside everyday sales activity.',
    icon: UserRound,
  },
  {
    title: 'Reports and approvals',
    description: 'Review sales, purchasing, and expense reports, with role-based access and approval workflows.',
    icon: ClipboardList,
  },
]

const benefits = [
  'Centralized Management for All Your Branches',
  'Real-Time Stock Monitoring and Expiry Alerts',
  'Powerful Reports and Analytics',
  'Secure and Flexible Access for Your Team',
]

const aboutCapabilities = [
  {
    title: 'Inventory and expiry visibility',
    description: 'Organize your medicine catalog, monitor stock by branch and batch, and review low-stock and expiry information.',
    icon: Boxes,
  },
  {
    title: 'Purchasing and stock movement',
    description: 'Keep supplier and purchase records together, receive stock, and coordinate transfers between branches.',
    icon: PackageCheck,
  },
  {
    title: 'Sales and customer records',
    description: 'Record point-of-sale transactions, manage customer details, and review previous sales activity.',
    icon: Store,
  },
  {
    title: 'Reports and team oversight',
    description: 'Review business reports and expenses, with role-based access and approval workflows for your team.',
    icon: ChartNoAxesCombined,
  },
]

const medicineShowcase = [
  { name: 'Metformin', category: 'Diabetes care', format: 'Tablets', tone: 'cream', image: 'metformin.jpg', stock: 420 },
  { name: 'Insulin', category: 'Diabetes care', format: 'Prescription item', tone: 'bronze', image: 'insulin.jpg', stock: 115 },
  { name: 'Paracetamol', category: 'Pain relief', format: 'Tablets', tone: 'caramel', image: 'paracetamol.jpg', stock: 850 },
  { name: 'Ibuprofen', category: 'Pain relief', format: 'Tablets', tone: 'espresso', image: 'ibuprofen.jpg', stock: 620 },
  { name: 'Cetirizine', category: 'Allergy care', format: 'Tablets', tone: 'bronze', image: 'cetirizine.jpg', stock: 310 },
  { name: 'Oral Rehydration Salts', category: 'Hydration', format: 'Sachets', tone: 'caramel', image: 'oral-rehydration-salts.jpg', stock: 180 },
  { name: 'Amoxicillin', category: 'Antibiotics', format: 'Prescription item', tone: 'espresso', image: 'amoxicillin.jpg', stock: 45 },
  { name: 'Vitamin C', category: 'Supplements', format: 'Tablets', tone: 'cream', image: 'vitamin-c.jpg', stock: 512 },
]

type MedicineShowcaseItem = (typeof medicineShowcase)[number]

const featuredMedicines: MedicineShowcaseItem[] = [
  {
    name: 'Omeprazole',
    category: 'Digestive care',
    format: 'Capsules',
    tone: 'cream',
    image: 'omeprazole.svg',
    stock: 340,
  },
  {
    name: 'Loratadine',
    category: 'Allergy care',
    format: 'Tablets',
    tone: 'bronze',
    image: 'loratadine.svg',
    stock: 230,
  },
]

function MedicineCard({ medicine }: { medicine: MedicineShowcaseItem }) {
  return (
    <article className="landing-medicine-card">
      <div className={`landing-medicine-card__art landing-medicine-card__art--${medicine.tone}`}>
        <img
          src={`/assets/medicine-catalog/${medicine.image}`}
          alt={`${medicine.name} sample product; ${medicine.stock <= 50 ? `${medicine.stock} units, low stock` : `${medicine.stock} units in stock`}.`}
        />
      </div>
      <div className="landing-medicine-card__copy">
        <span>{medicine.category}</span>
        <h3>{medicine.name}</h3>
        <p>{medicine.format}</p>
      </div>
    </article>
  )
}

function BrandMark({ footer = false }: { footer?: boolean }) {
  return (
    <Link className={`landing-brand${footer ? ' landing-brand--footer' : ''}`} to="/" aria-label="Ömür home">
      <span className="landing-brand__icon" aria-hidden="true"><Pill size={21} /><Cross size={12} /></span>
      <span className="landing-brand__copy">
        <strong>Ömür</strong>
        <small>Pharmacy Management System</small>
      </span>
    </Link>
  )
}

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const [activeNavigation, setActiveNavigation] = useState('#home')

  const closeMenu = () => setMenuOpen(false)
  const handleNavigationClick = (href: string) => {
    setActiveNavigation(href)
    closeMenu()
  }

  return (
    <main className="landing-page">
      <section className="landing-hero" id="home">
        <header className="landing-header">
          <div className="landing-header__inner">
            <BrandMark />
            <button className="landing-menu-toggle" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
            <nav className={`landing-nav${menuOpen ? ' landing-nav--open' : ''}`} aria-label="Main navigation">
              {navigation.map((item) => (
                <a key={item.label} className={activeNavigation === item.href ? 'landing-nav__active' : ''} href={item.href} onClick={() => handleNavigationClick(item.href)}>{item.label}{item.label === 'Features' && <ChevronDown size={13} />}</a>
              ))}
              <div className="landing-nav__mobile-actions">
                <Link className="landing-button landing-button--outline" to="/login" onClick={closeMenu}>Login</Link>
              </div>
            </nav>
            <div className="landing-header__actions">
              <Link className="landing-button landing-button--outline" to="/login">Login</Link>
            </div>
          </div>
        </header>

        <div className="landing-hero__glow landing-hero__glow--one" aria-hidden="true" />
        <div className="landing-hero__glow landing-hero__glow--two" aria-hidden="true" />
        <div className="landing-hero__inner">
          <div className="landing-hero__copy">
            <div className="landing-trust-badge"><ShieldCheck size={16} /> Smart <i /> Secure <i /> Scalable</div>
            <h1>Modern <span>Pharmacy</span><br />Management System</h1>
            <p>Manage multiple branches, track inventory, process sales, and monitor your business — all in one powerful platform.</p>
            <div className="landing-hero__actions">
              <Link className="landing-button landing-button--gold landing-button--large" to="/register">Get Started Free <ArrowRight size={17} /></Link>
              <button className="landing-button landing-button--watch" type="button" onClick={() => setDemoOpen(true)}><Play size={15} /> Watch Demo</button>
            </div>
          </div>
          <div className="landing-hero__visual" aria-label="Two pharmacists reviewing a tablet inside a modern pharmacy">
            <div className="landing-hero__photo">
              <img
                src="/assets/hero-pharmacist.jpg?v=homepage-reference"
                alt="Two pharmacists reviewing a tablet in a modern pharmacy, with medicine displayed in the foreground"
              />
            </div>
          </div>
        </div>
        <div className="landing-hero__curve" aria-hidden="true" />
      </section>

      <section className="landing-highlights" aria-label="Ömür highlights">
        {featureHighlights.map(({ label, icon: Icon }, index) => (
          <article key={index} className="landing-highlight">
            <Icon size={25} strokeWidth={2.2} />
            <strong>{label}</strong>
          </article>
        ))}
      </section>

      <div className="landing-container">
        <section className="landing-features" id="features" aria-labelledby="landing-features-title">
          <div className="landing-features__heading">
            <p className="landing-eyebrow"><span /> FEATURES</p>
            <h2 id="landing-features-title">Tools for the day-to-day work of your pharmacy</h2>
            <p>Ömür connects operational workflows across branches, from medicine stock and purchasing through sales, expenses, and reports.</p>
          </div>
          <div className="landing-features__grid">
            {featureDetails.map(({ title, description, icon: Icon }) => (
              <article className="landing-feature-card" key={title}>
                <span className="landing-feature-card__icon"><Icon size={21} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-medicines" id="medicines" aria-labelledby="landing-medicines-title">
          <div className="landing-medicines__heading">
            <div>
              <p className="landing-medicines__badge"><ClipboardList size={14} /> PRODUCT CATALOG</p>
              <h2 id="landing-medicines-title">A clear view of your medicine catalog</h2>
              <p>Keep everyday products organized and easy for your team to find.</p>
            </div>
          </div>
          <div className="landing-medicine-catalog">
            <div className="landing-medicine-grid">
              {medicineShowcase.map((medicine) => <MedicineCard key={medicine.name} medicine={medicine} />)}
            </div>
            <aside className="landing-medicine-featured" aria-label="Additional medicine">
              {featuredMedicines.map((medicine) => <MedicineCard key={medicine.name} medicine={medicine} />)}
            </aside>
          </div>
          <p className="landing-medicines__note">Sample products and stock counts are illustrative; your inventory may differ.</p>
        </section>

        <section className="landing-about" id="about">
          <div className="landing-about__image" role="img" aria-label="Warm illustration of pharmacy medicine bottles and capsules">
            <img src="/assets/about-pills.jpg" alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
            <div className="landing-bottle landing-bottle--one"><span><Cross size={25} /></span></div>
            <div className="landing-bottle landing-bottle--two" />
            <div className="landing-capsule landing-capsule--one" />
            <div className="landing-capsule landing-capsule--two" />
            <div className="landing-about__image-label"><Pill size={16} /> Thoughtfully made for pharmacy teams</div>
          </div>
          <div className="landing-about__story">
            <p className="landing-eyebrow"><span /> About Ömür</p>
            <h2>Your Complete <span>Pharmacy</span> Management Solution</h2>
            <p className="landing-about__description">Ömür brings the everyday work of running a pharmacy into one workspace. Teams can organize medicine catalogs, follow branch stock and expiry dates, record sales, coordinate purchasing, and review business activity in reports.</p>
            <p className="landing-about__description">Role-based tools help staff work within their responsibilities, while owners can oversee operations across branches. Ömür supports pharmacy operations; product selection and clinical decisions remain with qualified pharmacy professionals.</p>
            <a className="landing-text-link" href="#about-details">Explore the platform <ArrowUpRight size={17} /></a>
          </div>
          <div className="landing-benefits" id="why-us">
            <h2>Why Choose Ömür?</h2>
            <ul>
              {benefits.map((benefit) => <li key={benefit}><span><Check size={14} strokeWidth={3} /></span>{benefit}</li>)}
            </ul>
            <div className="landing-benefits__capsule" aria-hidden="true"><div className="landing-capsule landing-capsule--large" /></div>
          </div>
        </section>

        <section className="landing-about-details" id="about-details" aria-labelledby="landing-about-details-title">
          <div className="landing-about-details__heading">
            <p className="landing-eyebrow"><span /> EVERYDAY PHARMACY OPERATIONS</p>
            <h2 id="landing-about-details-title">Connected tools for the work behind the counter</h2>
            <p>Bring day-to-day workflows together so your team can keep records organized and understand what is happening across your pharmacy.</p>
          </div>
          <div className="landing-about-details__grid">
            {aboutCapabilities.map(({ title, description, icon: Icon }) => (
              <article className="landing-about-capability" key={title}>
                <span className="landing-about-capability__icon"><Icon size={21} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <p className="landing-about-details__note">Features and information shown to each person depend on their role and the pharmacy’s setup.</p>
        </section>

      </div>

      <section className="landing-cta">
        <div className="landing-cta__inner">
          <div className="landing-cta__icon" aria-hidden="true"><Pill size={27} /><Cross className="landing-cta__logo-cross" size={13} /></div>
          <div className="landing-cta__copy">
            <h2>Take Control of Your <span>Pharmacy</span> Today</h2>
            <p>Join pharmacies using Ömür to streamline their operations.</p>
          </div>
          <Link className="landing-button landing-button--gold landing-button--large" to="/register">Start Your Free Trial <ArrowRight size={17} /></Link>
          <div className="landing-cta__pills" aria-hidden="true">
            <img src="/assets/cta-pills.png" alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
            <span className="landing-capsule landing-capsule--cta landing-capsule--cta-one" />
            <span className="landing-capsule landing-capsule--cta landing-capsule--cta-two" />
            <span className="landing-capsule landing-capsule--cta landing-capsule--cta-three" />
          </div>
        </div>
      </section>

      <footer className="landing-footer" id="contact">
        <div className="landing-footer__main landing-container">
          <div className="landing-footer__brand"><BrandMark footer /><p>Smarter tools for healthier communities. Ömür brings medicine catalogs, branch inventory, purchasing, sales, stock transfers, and reports together in one workspace for pharmacy teams.</p></div>
          <div className="landing-footer__links"><h3>Quick Links</h3><div>{navigation.map((item) => <a key={item.label} href={item.href}>{item.label}</a>)}<Link to="/login">Login</Link></div></div>
          <div className="landing-footer__contact"><h3>Contact Info</h3><a href="tel:+251912345678">+251 912 345 678</a><a href="mailto:info@medipro.com">info@medipro.com</a><span>Addis Ababa, Ethiopia</span></div>
          <div className="landing-footer__social"><h3>Follow Us</h3><div><a href="#contact" aria-label="Facebook">f</a><a href="#contact" aria-label="X">𝕏</a><a href="#contact" aria-label="LinkedIn">in</a><a href="#contact" aria-label="YouTube"><Play size={14} fill="currentColor" /></a></div></div>
        </div>
        <div className="landing-footer__bottom"><div className="landing-container"><span>© 2026 Ömür. All rights reserved.</span><span>Smarter Pharmacy. Healthier Community.</span></div></div>
      </footer>

      {demoOpen && <div className="landing-demo-backdrop" role="presentation" onClick={() => setDemoOpen(false)}><section className="landing-demo-dialog" role="dialog" aria-modal="true" aria-labelledby="landing-demo-title" onClick={(event) => event.stopPropagation()}><button type="button" aria-label="Close demo dialog" onClick={() => setDemoOpen(false)}><X size={19} /></button><div className="landing-demo-dialog__icon"><Play size={24} fill="currentColor" /></div><h2 id="landing-demo-title">See Ömür in action</h2><p>Explore the Ömür workspace and see how inventory, sales, and branch operations come together.</p><Link className="landing-button landing-button--gold" to="/login">Open workspace <ArrowRight size={16} /></Link></section></div>}
    </main>
  )
}

export default LandingPage
