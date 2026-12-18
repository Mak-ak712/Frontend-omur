import { lazy, Suspense, useState } from 'react'
import { ArrowRight, Cross, Eye, EyeOff, LockKeyhole, Mail, Pill } from 'lucide-react'
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.tsx'
import './App.css'

const LandingPage = lazy(() => import('./pages/LandingPage.tsx'))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.tsx'))
const Dashboard = lazy(() => import('./pages/dashboards/Dashboard.tsx'))
const AccessDenied = lazy(() => import('./pages/system/AccessDenied.tsx'))
const PageNotFound = lazy(() => import('./pages/system/PageNotFound.tsx'))
const ChangePassword = lazy(() => import('./pages/auth/ChangePassword.tsx'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage.tsx'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage.tsx'))
const MyProfile = lazy(() => import('./pages/users/MyProfile.tsx'))
const UserManagement = lazy(() => import('./pages/users/UserManagement.tsx'))

function LoginPage() {
  const navigate = useNavigate()
  const { signIn, isLoading: authLoading, serviceUnavailable } = useAuth()
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notice, setNotice] = useState('')

  return (
    <main className="login-page">
      <section className="login-shell" aria-label="Ömür sign in">
        <div className="form-panel">
          <div className="form-topline">
            <span className="secure-label"><LockKeyhole size={13} /> SECURE PORTAL</span>
            <span className="support-label">Need help? <a href="mailto:support@medipro.com">Contact support</a></span>
          </div>

          <div className="form-content">
            <Link className="login-brand" to="/" aria-label="Ömür home">
              <span className="login-brand__mark" aria-hidden="true"><Pill size={21} /><Cross size={12} /></span>
              <span className="login-brand__copy"><strong>Ömür</strong><small>Pharmacy Management System</small></span>
            </Link>

            <form className="login-form" onSubmit={async (event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              setIsSubmitting(true)
              try {
                const user = await signIn(String(form.get('email')), String(form.get('password')), rememberMe)
                if (!user) {
                  setNotice('Email or password is incorrect.')
                  return
                }
                setNotice('')
                navigate('/dashboard')
              } catch (error) {
                setNotice(error instanceof Error ? error.message : 'Sign-in failed. Try again.')
              } finally {
                setIsSubmitting(false)
              }
            }}>
              <label htmlFor="email">Email address</label>
              <div className="input-wrap">
                <Mail size={17} aria-hidden="true" />
                <input id="email" name="email" type="email" placeholder="you@pharmacy.com" autoComplete="username" required />
              </div>

              <div className="password-label-row">
                <label htmlFor="password">Password</label>
                <button className="text-button" type="button" onClick={() => navigate('/forgot-password')}>Forgot password?</button>
              </div>
              <div className="input-wrap">
                <LockKeyhole size={17} aria-hidden="true" />
                <input id="password" name="password" type={passwordVisible ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required />
                <button className="visibility-button" type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} onClick={() => setPasswordVisible(!passwordVisible)}>
                  {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              <label className="remember-row">
                <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                <span className="custom-check" aria-hidden="true" />
                <span>Remember me</span>
              </label>

              <button className="sign-in-button" type="submit" disabled={authLoading || isSubmitting}>
                {isSubmitting ? 'Signing in…' : authLoading ? 'Checking session…' : 'Sign in'} <ArrowRight size={14} aria-hidden="true" />
              </button>
              {serviceUnavailable && !notice && <p className="form-notice" role="alert">The backend is unavailable. Check that the API is running, then try again.</p>}
              {notice && <p className="form-notice" role="status">{notice}</p>}
            </form>

            <p className="register-prompt">New to Ömür? <button className="text-button register-button" type="button" onClick={() => navigate('/register')}>Request access</button></p>
          </div>

          <footer className="form-footer">
            <span>© 2025 Ömür Systems</span>
            <div><a href="#privacy">Privacy</a><a href="#terms">Terms</a></div>
          </footer>
        </div>
      </section>
    </main>
  )
}

function DashboardPage() {
  const navigate = useNavigate()
  const { user, isLoading, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')
  if (isLoading) return <main style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', color: '#365B3D', fontSize: 10.2 }}>Checking sign-in...</main>
  if (!user) return <Navigate to="/login" replace />
  return (
    <Suspense fallback={<main style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', color: '#365B3D', fontSize: 10.2 }}>Loading dashboard...</main>}>
      <>
        {signOutError && <p role="alert" className="form-notice">{signOutError}</p>}
        <Dashboard onSignOut={async () => {
          try {
            await signOut()
            navigate('/login', { replace: true })
          } catch (error) {
            setSignOutError(error instanceof Error ? error.message : 'Could not sign out. Try again.')
          }
        }} />
      </>
    </Suspense>
  )
}

function AppRoutes() {
  return (
    <Suspense fallback={<main style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', color: '#365B3D', fontSize: 10.2 }}>Loading...</main>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/access-denied" element={<AccessDenied onGoBack={() => window.history.back()} onGoDashboard={() => window.location.assign('/dashboard')} />} />
        <Route path="/change-password" element={<ChangePassword onBack={() => window.history.back()} />} />
        <Route path="/my-profile" element={<MyProfile onBack={() => window.location.assign('/dashboard')} onChangePassword={() => window.location.assign('/change-password')} />} />
        <Route path="/users" element={<UserManagement onNavigateHome={() => window.location.assign('/dashboard')} />} />
        <Route path="/404" element={<PageNotFound onBack={() => window.history.back()} onDashboard={() => window.location.assign('/dashboard')} />} />
        <Route path="*" element={<PageNotFound onBack={() => window.history.back()} onDashboard={() => window.location.assign('/dashboard')} />} />
      </Routes>
      </Suspense>
  )
}

export default AppRoutes
