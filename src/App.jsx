import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import SignIn from './pages/SignIn/SignIn'
import Toast from './components/Toast/Toast'
import { LoadingScreen, NotConfiguredScreen } from './components/layout/BrandScreen'
import { authApi, isJwtExpired, setUnauthorizedHandler } from './api'
import { isApiConfigured } from './config'
import { useTheme } from './hooks/useTheme'
import { forgetFeeds } from './features/dashboard/feedStore'
import { forgetQrSession } from './lib/qrSession'
import { clearPropertySync } from './utils/propertySync'

const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard'))

const SESSION_EXPIRED = { type: 'warning', message: 'Your session has expired. Sign in again.' }

const readSession = () => {
  const token = localStorage.getItem('authToken')
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null')
    if (user && token && !isJwtExpired(token)) return user
  } catch { /* unreadable session: treat as signed out */ }
  localStorage.removeItem('authToken')
  localStorage.removeItem('currentUser')
  return null
}

/** The old results address can carry filters in its history state. */
const RedirectToSearch = () => {
  const location = useLocation()
  return <Navigate to={{ pathname: '/search', search: location.search }} state={location.state} replace />
}

const RequireAuth = ({ user, rememberPage, children }) => {
  const location = useLocation()
  if (user) return children
  const from = rememberPage ? `${location.pathname}${location.search}` : undefined
  return <Navigate to="/signin" state={{ from }} replace />
}

const SignInRoute = ({ user, ...props }) => {
  const location = useLocation()
  if (user) return <Navigate to={location.state?.from || '/'} replace />
  return <SignIn {...props} />
}

function App() {
  const { theme, toggleTheme } = useTheme()
  const [toast, setToast] = useState(null)
  const [authUser, setAuthUser] = useState(readSession)
  // After a deliberate sign out, the next person starts on their own home page
  const [rememberPage, setRememberPage] = useState(true)
  const clearToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (authUser) {
      localStorage.setItem('currentUser', JSON.stringify(authUser))
    } else {
      localStorage.removeItem('currentUser')
      localStorage.removeItem('authToken')
      forgetFeeds()
      forgetQrSession()
    }
  }, [authUser])

  // Any 401 from the server ends the session
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthUser(null)
      setToast(SESSION_EXPIRED)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  // The token can also expire while the page stays open
  useEffect(() => {
    if (!authUser) return undefined
    const id = setInterval(() => {
      const token = localStorage.getItem('authToken')
      if (token && isJwtExpired(token)) {
        setAuthUser(null)
        setToast(SESSION_EXPIRED)
      }
    }, 30 * 1000)
    return () => clearInterval(id)
  }, [authUser])

  const handleSignIn = useCallback((user) => {
    setRememberPage(true)
    // Stored now, not after render: the first requests read the user ID from here
    localStorage.setItem('currentUser', JSON.stringify(user))
    setAuthUser(user)
  }, [])

  const handleSignOut = useCallback(async () => {
    try {
      await authApi.logout()
    } catch { /* still clear the local session */ }
    localStorage.removeItem('authToken')
    localStorage.removeItem('property_search_filters')
    clearPropertySync()
    setRememberPage(false)
    setAuthUser(null)
    setToast({ type: 'success', message: 'You have signed out.' })
  }, [])

  if (!isApiConfigured) return <NotConfiguredScreen />

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<LoadingScreen />}>
          <Routes>
            <Route path="/signin" element={<SignInRoute user={authUser} onSignIn={handleSignIn} />} />
            <Route path="/signup" element={<Navigate to="/signin" replace />} />
            <Route path="/results" element={<RedirectToSearch />} />
            <Route
              path="*"
              element={
                <RequireAuth user={authUser} rememberPage={rememberPage}>
                  <Dashboard
                    user={authUser}
                    onUserUpdate={setAuthUser}
                    onSignOut={handleSignOut}
                    setToast={setToast}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                  />
                </RequireAuth>
              }
            />
          </Routes>
        </Suspense>
        <Toast toast={toast} onClose={clearToast} />
      </BrowserRouter>
    </MotionConfig>
  )
}

export default App
