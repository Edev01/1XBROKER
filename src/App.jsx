import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import SignIn from './pages/SignIn/SignIn'
import Dashboard from './pages/Dashboard/Dashboard'
import Toast from './components/Toast/Toast'
import propsyncLogo from './assets/propsync-logo.png'
import { authApi, setUnauthorizedHandler, isJwtExpired } from './api'
import { clearPropertySync } from './utils/propertySync'

const BrandSkyline = ({ className }) => (
  <svg viewBox="0 0 640 240" preserveAspectRatio="none" className={className} aria-hidden="true">
    <g fill="currentColor" fillOpacity="0.07">
      <rect x="0" y="120" width="78" height="120" rx="3" />
      <rect x="86" y="70" width="62" height="170" rx="3" />
      <path d="M156 96l40-30 40 30v144h-80z" />
      <rect x="244" y="44" width="70" height="196" rx="3" />
      <rect x="322" y="108" width="54" height="132" rx="3" />
      <path d="M384 130l38-28 38 28v110h-76z" />
      <rect x="468" y="62" width="66" height="178" rx="3" />
      <rect x="542" y="118" width="98" height="122" rx="3" />
    </g>
    <g fill="currentColor" fillOpacity="0.12">
      <rect x="16" y="140" width="10" height="14" rx="2" />
      <rect x="38" y="140" width="10" height="14" rx="2" />
      <rect x="16" y="170" width="10" height="14" rx="2" />
      <rect x="38" y="170" width="10" height="14" rx="2" />
      <rect x="102" y="94" width="10" height="14" rx="2" />
      <rect x="122" y="94" width="10" height="14" rx="2" />
      <rect x="102" y="126" width="10" height="14" rx="2" />
      <rect x="122" y="126" width="10" height="14" rx="2" />
      <rect x="182" y="132" width="28" height="24" rx="3" />
      <rect x="260" y="70" width="12" height="16" rx="2" />
      <rect x="284" y="70" width="12" height="16" rx="2" />
      <rect x="260" y="104" width="12" height="16" rx="2" />
      <rect x="284" y="104" width="12" height="16" rx="2" />
      <rect x="336" y="132" width="12" height="16" rx="2" />
      <rect x="356" y="132" width="12" height="16" rx="2" />
      <rect x="408" y="164" width="28" height="24" rx="3" />
      <rect x="484" y="90" width="12" height="16" rx="2" />
      <rect x="508" y="90" width="12" height="16" rx="2" />
      <rect x="484" y="124" width="12" height="16" rx="2" />
      <rect x="508" y="124" width="12" height="16" rx="2" />
      <rect x="562" y="146" width="12" height="16" rx="2" />
      <rect x="586" y="146" width="12" height="16" rx="2" />
    </g>
  </svg>
)

function AppContent({ toast, setToast, theme, setTheme, authUser, setAuthUser, handleSignOut }) {
  const location = useLocation()
  const navigate = useNavigate()
  const isSignIn = location.pathname === '/signin'

  // Force light mode everywhere; theme toggle is hidden but plumbing kept.
  useEffect(() => {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('theme', 'light')
    if (theme !== 'light') setTheme('light')
  }, [theme, setTheme])

  // Any API 401 / expired JWT → clear session and force login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthUser(null)
      setToast({ type: 'error', message: 'Session expired. Please sign in again.' })
      navigate('/signin', { replace: true })
    })
    return () => setUnauthorizedHandler(null)
  }, [navigate, setAuthUser, setToast])

  if (isSignIn) {
    return (
      <div className="h-dvh overflow-hidden bg-slate-50 text-slate-800 relative font-sans">
        <main className="relative z-10 w-full">
          <Routes>
            <Route
              path="/signin"
              element={
                authUser
                  ? <Navigate to="/dashboard" replace />
                  : (
                    <div className="relative flex h-dvh overflow-hidden bg-slate-50">
                      <div className="relative hidden w-1/2 overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-950 lg:flex xl:w-[55%]">
                        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/25 blur-[120px]" />
                        <div className="pointer-events-none absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-sky-400/15 blur-[130px]" />

                        <BrandSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-64 w-full text-white" />

                        <div className="relative z-10 flex h-full w-full flex-col justify-center p-10 xl:p-14">
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur-sm">
                              <img src={propsyncLogo} alt="" className="h-8 w-8 object-contain" />
                            </div>
                            <div>
                              <p className="text-lg font-black tracking-tight text-white">PropSync</p>
                              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">Real Estate Deal Desk</p>
                            </div>
                          </div>

                          <div className="max-w-md py-8">
                            <h1 className="text-4xl font-black leading-[1.12] tracking-tight text-white xl:text-[2.7rem]">
                              Every property lead,
                              <br />
                              synced in one place.
                            </h1>
                            <p className="mt-4 text-sm leading-relaxed text-white/70">
                              Capture listings the moment they land in your WhatsApp groups, keep buyer
                              requirements organised, and move on the right deal before anyone else does.
                            </p>

                            <ul className="mt-9 space-y-4">
                              {[
                                {
                                  title: 'Listings straight from your groups',
                                  body: 'Monitored chats turn into structured property records automatically.',
                                  icon: 'M2.25 21h19.5M4.5 21V7.5l7.5-4.5 7.5 4.5V21M9 21v-6h6v6M9 10.5h.008v.008H9V10.5zm3 0h.008v.008H12V10.5zm3 0h.008v.008H15V10.5z',
                                },
                                {
                                  title: 'Search that speaks your language',
                                  body: 'Filter by area, budget, bedrooms and type, no scrolling through chat history.',
                                  icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
                                },
                                {
                                  title: 'One shared board for the team',
                                  body: 'Every agent sees the same inventory, the same buyers, the same day.',
                                  icon: 'M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z',
                                },
                              ].map((feature) => (
                                <li key={feature.title} className="flex gap-3.5">
                                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                                    <svg className="h-[18px] w-[18px] text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d={feature.icon} />
                                    </svg>
                                  </span>
                                  <div>
                                    <p className="text-sm font-bold text-white">{feature.title}</p>
                                    <p className="mt-0.5 text-xs leading-relaxed text-white/60">{feature.body}</p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>

                        </div>
                      </div>

                      <div className="flex h-full w-full flex-1 flex-col overflow-y-auto lg:overflow-hidden lg:items-center lg:justify-center lg:px-8 lg:py-0">
                        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-950 px-6 pb-20 pt-9 lg:hidden">
                          <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/25 blur-[90px]" />
                          <BrandSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full text-white" />
                          <div className="relative z-10 flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur-sm">
                              <img src={propsyncLogo} alt="" className="h-7 w-7 object-contain" />
                            </div>
                            <div>
                              <p className="text-base font-black tracking-tight text-white">PropSync</p>
                              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">Real Estate Deal Desk</p>
                            </div>
                          </div>
                          <p className="relative z-10 mt-5 max-w-[19rem] text-xl font-black leading-[1.2] tracking-tight text-white">
                            Every property lead, synced in one place.
                          </p>
                        </div>

                        <div className="relative z-10 mx-auto -mt-12 w-full max-w-[440px] px-4 pb-10 lg:mt-0 lg:px-0 lg:pb-0">
                          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.06)] sm:p-9">
                            <SignIn setAuthUser={setAuthUser} setToast={setToast} />
                          </div>
                          <p className="mt-5 text-center text-[11px] font-medium text-slate-400">
                            Need an account? Ask your PropSync administrator to invite you.
                          </p>
                        </div>
                      </div>
                    </div>
                  )
              }
            />
            <Route path="*" element={<Navigate to="/signin" replace />} />
          </Routes>
        </main>
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 relative overflow-hidden font-sans transition-colors">
      <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-blue-500/8 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-slate-400/10 blur-[150px] pointer-events-none" />
      <div className="absolute inset-0 bg-grid-pattern opacity-100 pointer-events-none" />

      <main className="relative z-10 w-full">
        <Routes>
          <Route path="/" element={<Navigate to="/signin" replace />} />
          <Route path="/signin" element={<Navigate to="/dashboard" replace />} />
          <Route path="/signup" element={<Navigate to="/signin" replace />} />
          <Route
            path="/dashboard"
            element={
              authUser
                ? <Dashboard user={authUser} onUserUpdate={setAuthUser} onSignOut={handleSignOut} setToast={setToast} theme={theme} setTheme={setTheme} />
                : <Navigate to="/signin" replace />
            }
          />
          <Route
            path="/results"
            element={
              authUser
                ? <Navigate to="/dashboard" replace state={location.state || {}} />
                : <Navigate to="/signin" replace />
            }
          />
          <Route path="*" element={<Navigate to="/signin" replace />} />
        </Routes>
      </main>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function App() {
  const [toast, setToast] = useState(null)
  const [theme, setTheme] = useState(() => {
    // Always start in light mode (dark toggle is hidden).
    localStorage.setItem('theme', 'light')
    return 'light'
  })

  // Auth state — read initial value from localStorage on load
  const [authUser, setAuthUser] = useState(() => {
    const saved = localStorage.getItem('currentUser')
    const token = localStorage.getItem('authToken')
    if (saved && !token) {
      localStorage.removeItem('currentUser')
      return null
    }
    if (token && isJwtExpired(token)) {
      localStorage.removeItem('authToken')
      localStorage.removeItem('currentUser')
      return null
    }
    return saved ? JSON.parse(saved) : null
  })

  // If token expires while the tab stays open, kick to login
  useEffect(() => {
    const check = () => {
      const token = localStorage.getItem('authToken')
      if (!token || !authUser) return
      if (isJwtExpired(token)) {
        localStorage.removeItem('authToken')
        localStorage.removeItem('currentUser')
        setAuthUser(null)
        setToast({ type: 'error', message: 'Session expired. Please sign in again.' })
      }
    }
    check()
    const id = setInterval(check, 30 * 1000)
    return () => clearInterval(id)
  }, [authUser])

  // Pre-seed demo expired user into LocalStorage
  useEffect(() => {
    const localUsers = JSON.parse(localStorage.getItem('local_users') || '[]')
    const demoExpiredUser = {
      fullName: 'Expired Demo User',
      email: 'aftersubscription@gmail.com',
      password: 'Zhsk99100$',
      role: 'user',
      joinedAt: '2025-01-01T00:00:00.000Z',
      subscriptionStatus: 'expired',
      subscriptionStartDate: '2025-01-01T00:00:00.000Z',
      subscriptionEndDate: '2025-07-01T00:00:00.000Z'
    }

    const idx = localUsers.findIndex(u => u.email?.toLowerCase() === demoExpiredUser.email.toLowerCase())
    if (idx !== -1) {
      localUsers[idx] = demoExpiredUser
    } else {
      localUsers.push(demoExpiredUser)
    }
    localStorage.setItem('local_users', JSON.stringify(localUsers))
  }, [])

  // Sync authUser state to localStorage
  useEffect(() => {
    if (authUser) {
      localStorage.setItem('currentUser', JSON.stringify(authUser))
    } else {
      localStorage.removeItem('currentUser')
      localStorage.removeItem('authToken')
    }
  }, [authUser])

  // Auto-dismiss toast after 4 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  const handleSignOut = async () => {
    try {
      await authApi.logout()
    } catch (_) {
      /* still clear local session */
    }
    localStorage.removeItem('authToken')
    localStorage.removeItem('admin_active_tab')
    localStorage.removeItem('user_active_tab')
    localStorage.removeItem('property_search_filters')
    clearPropertySync()
    setAuthUser(null)
    setToast({ type: 'success', message: 'Logged out successfully' })
  }

  return (
    <BrowserRouter>
      <AppContent
        toast={toast}
        setToast={setToast}
        theme={theme}
        setTheme={setTheme}
        authUser={authUser}
        setAuthUser={setAuthUser}
        handleSignOut={handleSignOut}
      />
    </BrowserRouter>
  )
}

export default App
