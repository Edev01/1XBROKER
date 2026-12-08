import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CreditCard, Flag, Heart, KeyRound, LayoutDashboard, LifeBuoy, MessagesSquare, QrCode, Search } from 'lucide-react'
import AppShell from '../../../components/layout/AppShell'
import PropertyFilters, { DEFAULT_FILTERS } from '../../../components/PropertyFilters/PropertyFilters'
import QRConnect from '../../../components/QRConnect/QRConnect'
import MessagesPage from '../../../features/messages/MessagesPage'
import DashboardHome from '../../../features/blocks/DashboardHome'
import { addSavedSearch, describeSearch, isSearchSaved, markSearchSeen, readSavedSearches, removeSavedSearch } from '../../../features/dashboard/searchStore'
import ResetPassword from '../../../components/ResetPassword/ResetPassword'
import Complaints from '../../../components/Complaints/Complaints'
import FavoritesPage from '../../../components/Favorites/FavoritesPage'
import { Button, Modal, PageHeader } from '../../../components/ui'
import Results from '../../Results/Results'
import { billingApi, isWhatsAppConnected, qrApi } from '../../../api'
import { useBillingSync } from '../../../hooks/useBillingSync'
import { getSubscriptionInfo } from '../../../utils/subscription'

const PAGES = {
  '/dashboard': 'Dashboard',
  '/search': 'Search',
  '/favourites': 'Favourites',
  '/flagged': 'Flagged prices',
  '/whatsapp': 'WhatsApp',
  '/messages': 'Messages',
  '/support': 'Support',
  '/account/password': 'Change password',
}

const WHATSAPP_CHECK_MS = 60 * 1000
const SUB_PROMPT_KEY = 'datalou_sub_prompt_dismissed'
const FLAGGED_FILTERS = { ...DEFAULT_FILTERS, priceFlagged: true, status: 'ALL', sortBy: 'Newest First' }

const withDefaults = (filters) => ({
  ...DEFAULT_FILTERS,
  ...filters,
  status: filters?.status || 'ALL',
  sortBy: filters?.sortBy || 'Newest First',
})

const readSavedFilters = () => {
  try {
    const merged = { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem('property_search_filters') || '{}') }
    // Migrate old "All" area unit → Sq. Ft. (area range needs a concrete unit)
    if (!merged.areaUnit || merged.areaUnit === 'All') merged.areaUnit = 'Sq. Ft.'
    return merged
  } catch {
    return DEFAULT_FILTERS
  }
}

const wasPromptDismissed = () => {
  try {
    return sessionStorage.getItem(SUB_PROMPT_KEY) === '1'
  } catch {
    return false
  }
}

const isFirstLoginUser = (user) => (
  user?.isFirstLogin === true || [true, 1, '1', 'true'].includes(user?.is_first_login)
)

const days = (count) => `${count} day${count === 1 ? '' : 's'}`

const PaymentRequired = ({ user, subInfo, paying, onPay }) => (
  <div className="page-enter mx-auto flex max-w-lg flex-col items-start px-6 py-16">
    <CreditCard className="size-8 text-link" strokeWidth={1.5} aria-hidden="true" />
    <h1 className="mt-4 text-2xl font-semibold">Payment required</h1>
    <p className="mt-2 text-sm leading-6 text-muted">
      Search, WhatsApp and messages are locked until you pay for this month
      {subInfo.endDateStr ? ` (your grace period ended ${subInfo.endDateStr})` : ''}.
    </p>
    <dl className="mt-6 w-full divide-y divide-line rounded-2xl border border-line bg-surface text-sm">
      {[
        ['Account', user?.fullName || user?.name || user?.email],
        ['Plan', 'PKR 7,000 per month'],
        ['Status', String(subInfo.status || 'unpaid').replace('_', ' ')],
      ].map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-muted">{label}</dt>
          <dd className="text-right font-medium first-letter:uppercase">{value}</dd>
        </div>
      ))}
    </dl>
    <Button size="lg" className="mt-6" loading={paying} onClick={onPay}>
      {paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}
    </Button>
  </div>
)

const UserDashboard = ({ user, onUserUpdate, onSignOut, setToast, theme, onToggleTheme }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname.replace(/(.)\/+$/, '$1')
  const pageTitle = PAGES[path]
  const onSearch = path === '/search'

  const [showFirstLoginPrompt, setShowFirstLoginPrompt] = useState(() => isFirstLoginUser(user))
  const [whatsappConnected, setWhatsappConnected] = useState(user?.whatsappConnected ?? null)
  const [showWhatsappModal, setShowWhatsappModal] = useState(false)
  const [subPromptDismissed, setSubPromptDismissed] = useState(wasPromptDismissed)
  const [filters, setFilters] = useState(readSavedFilters)
  // Kept while visiting other pages, so Back returns to the same results
  const [committedFilters, setCommittedFilters] = useState(null)
  const searchScrollRef = useRef(0)
  const [paying, setPaying] = useState(false)
  const [favourites, setFavourites] = useState(null)
  const [favouritesKey, setFavouritesKey] = useState(0)
  const [savedSearches, setSavedSearches] = useState(() => readSavedSearches(user?.id))
  const [whatsappDetails, setWhatsappDetails] = useState(null)
  const [whatsappCheckFailed, setWhatsappCheckFailed] = useState(false)
  const mainRef = useRef(null)

  const subInfo = getSubscriptionInfo(user)
  const locked = subInfo.isExpired

  useBillingSync({ onUserUpdate, setToast })

  const startPay = async () => {
    setPaying(true)
    try {
      const payload = await billingApi.checkout()
      const url = payload?.data?.url || payload?.url
      if (!url) throw new Error(payload?.message || 'Checkout is not ready yet')
      window.location.href = url
    } catch (err) {
      setToast?.({ type: 'error', message: err.message || 'Could not start payment' })
      setPaying(false)
    }
  }

  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} | Datalou` : 'Datalou'
  }, [pageTitle])

  // Each page starts at the top, except Search, which returns to where the agent was
  useLayoutEffect(() => {
    mainRef.current?.scrollTo(0, onSearch ? searchScrollRef.current : 0)
  }, [path, onSearch])

  const toTop = () => {
    searchScrollRef.current = 0
    mainRef.current?.scrollTo(0, 0)
  }

  useEffect(() => {
    localStorage.setItem('property_search_filters', JSON.stringify(filters))
  }, [filters])

  // The dashboard and the old /results address pass filters in the history state.
  // Each entry is used once, so Back returns to the agent's latest results.
  const usedEntriesRef = useRef(new Set())
  useEffect(() => {
    const incoming = location.state?.filters
    if (!incoming || typeof incoming !== 'object' || usedEntriesRef.current.has(location.key)) return
    usedEntriesRef.current.add(location.key)
    const normalized = withDefaults(incoming)
    // The form has no status field, so a status must not carry over to the next search
    setFilters({ ...normalized, status: 'ALL' })
    searchScrollRef.current = 0
    setCommittedFilters(normalized)
    setSavedSearches(markSearchSeen(user?.id, normalized))
  }, [location.state, location.key, user?.id])

  // The WhatsApp page checks for itself while it is open
  const onWhatsApp = path === '/whatsapp'
  useEffect(() => {
    if (!user?.id || locked || onWhatsApp) return undefined
    let active = true
    const check = async () => {
      if (document.hidden) return
      try {
        const response = await qrApi.getConnectionStatus()
        if (!active) return
        const connected = isWhatsAppConnected(response)
        setWhatsappConnected(connected)
        setWhatsappDetails(response?.data || response)
        setWhatsappCheckFailed(false)
        onUserUpdate?.((current) => (current && current.whatsappConnected !== connected ? { ...current, whatsappConnected: connected } : current))
      } catch {
        if (active) setWhatsappCheckFailed(true)
      }
    }
    check()
    const timer = setInterval(check, WHATSAPP_CHECK_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [user?.id, locked, onWhatsApp, onUserUpdate])

  // The server doesn't say when the link was last up, so this browser remembers when it last saw it
  const seenKey = `datalou_whatsapp_seen_${user?.id}`
  useEffect(() => {
    if (!isWhatsAppConnected(whatsappDetails)) return
    try { localStorage.setItem(seenKey, String(Date.now())) } catch { /* nothing to show later */ }
  }, [whatsappDetails, seenKey])

  // Offered once per visit
  const whatsappOfferedRef = useRef(false)
  useEffect(() => {
    if (whatsappConnected) setShowWhatsappModal(false)
    else if (whatsappConnected === false && onSearch && !locked && !whatsappOfferedRef.current) {
      whatsappOfferedRef.current = true
      setShowWhatsappModal(true)
    }
  }, [onSearch, whatsappConnected, locked])

  // Search opens with listings already on screen
  useEffect(() => {
    if (onSearch && !locked && !location.state?.filters) setCommittedFilters((current) => current || withDefaults(filters))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- typing must not start a search
  }, [onSearch, locked, location.state])

  const handlePasswordChanged = () => {
    setShowFirstLoginPrompt(false)
    onUserUpdate?.((current) => (current ? { ...current, is_first_login: false, isFirstLogin: false } : current))
  }

  const handleSearch = (applied) => {
    const normalized = withDefaults(applied)
    toTop()
    setFilters(normalized)
    setCommittedFilters(normalized)
    setSavedSearches(markSearchSeen(user?.id, normalized))
  }

  const removeSearch = (search) => {
    setSavedSearches(removeSavedSearch(user?.id, search.filters))
    setToast({ type: 'info', message: `Removed saved search: ${describeSearch(search.filters).title}` })
  }

  const searchSaved = Boolean(committedFilters && isSearchSaved(savedSearches, committedFilters))
  const toggleSaved = () => {
    if (searchSaved) {
      removeSearch({ filters: committedFilters })
      return
    }
    try {
      setSavedSearches(addSavedSearch(user?.id, committedFilters))
      setToast({ type: 'success', message: 'Search saved. New matches will show on your dashboard.' })
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'The search was not saved' })
    }
  }

  const startFreshSearch = useCallback(() => {
    searchScrollRef.current = 0
    setFilters(DEFAULT_FILTERS)
    setCommittedFilters(withDefaults(DEFAULT_FILTERS))
  }, [])

  if (!pageTitle) {
    return <Navigate to={{ pathname: '/dashboard', search: path === '/' ? location.search : '' }} state={location.state} replace />
  }

  const navGroups = [
    [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      // Choosing Search while already there starts a fresh search
      { to: '/search', label: 'Search', icon: Search, onSelect: onSearch ? startFreshSearch : undefined },
      { to: '/favourites', label: 'Favourites', icon: Heart },
      { to: '/flagged', label: 'Flagged prices', icon: Flag },
    ],
    [
      { to: '/messages', label: 'Messages', icon: MessagesSquare },
      { to: '/whatsapp', label: 'WhatsApp', icon: QrCode },
    ],
    [
      { to: '/support', label: 'Support', icon: LifeBuoy },
      { to: '/account/password', label: 'Change password', icon: KeyRound },
    ],
  ]

  const showSubPrompt = !showFirstLoginPrompt && !subPromptDismissed && subInfo.canPay && !locked
  const dismissSubPrompt = () => {
    try { sessionStorage.setItem(SUB_PROMPT_KEY, '1') } catch { /* private mode */ }
    setSubPromptDismissed(true)
  }

  return (
    <AppShell
      home="/dashboard"
      groups={navGroups}
      user={user}
      theme={theme}
      onToggleTheme={onToggleTheme}
      onSignOut={onSignOut}
      onPay={subInfo.canPay ? startPay : undefined}
      paying={paying}
    >
      {subInfo.canPay && !locked ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
          <p className="text-sm">
            {subInfo.daysLeft > 0
              ? `Your subscription is due. ${days(subInfo.daysLeft)} left before your account locks.`
              : 'Your subscription is due. Pay now to avoid losing access.'}
          </p>
          <Button size="sm" loading={paying} onClick={startPay}>{paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}</Button>
        </div>
      ) : null}

      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        onScroll={(event) => { if (onSearch) searchScrollRef.current = event.currentTarget.scrollTop }}
        className={`relative min-h-0 flex-1 ${path === '/messages' && !locked ? 'overflow-hidden' : 'overflow-y-auto'}`}
      >
        {locked && path !== '/account/password' ? (
          <PaymentRequired user={user} subInfo={subInfo} paying={paying} onPay={startPay} />
        ) : null}

        {!locked ? (
          <>
            {path === '/dashboard' ? (
              <DashboardHome
                theme={theme}
                user={user}
                favourites={favourites}
                savedSearches={savedSearches}
                onRemoveSearch={removeSearch}
                whatsapp={{ connected: whatsappConnected, details: whatsappDetails, checkFailed: whatsappCheckFailed, seenAt: Number(localStorage.getItem(seenKey)) }}
                onNewSearch={startFreshSearch}
                onReload={() => setFavouritesKey((key) => key + 1)}
                setToast={setToast}
              />
            ) : null}

            <div hidden={!onSearch}>
              <PropertyFilters
                filters={filters}
                setFilters={setFilters}
                onSearch={handleSearch}
                saved={searchSaved}
                onToggleSaved={committedFilters ? toggleSaved : undefined}
              />
              {committedFilters ? <Results filters={committedFilters} favourites={favourites?.items} setToast={setToast} /> : null}
            </div>

            {/* Opening it claims a WhatsApp session, leaving gives an unused one back */}
            {onWhatsApp ? <QRConnect onConnectionChange={setWhatsappConnected} onDetails={setWhatsappDetails} /> : null}

            <section hidden={path !== '/favourites'} aria-label="Favourites">
              <FavoritesPage key={favouritesKey} user={user} visible={path === '/favourites'} setToast={setToast} onLoaded={setFavourites} />
            </section>

            {path === '/messages' ? (
              <MessagesPage setToast={setToast} onGoToConnect={() => navigate('/whatsapp')} />
            ) : null}
            {path === '/support' ? <Complaints user={user} setToast={setToast} /> : null}
            {path === '/flagged' ? (
              <div>
                <PageHeader icon={Flag} title="Flagged prices" description="Listings whose price looks wrong. Check the original message before you share them." />
                <div className="content-enter"><Results filters={FLAGGED_FILTERS} favourites={favourites?.items} setToast={setToast} /></div>
              </div>
            ) : null}
          </>
        ) : null}

        {path === '/account/password' ? (
          <ResetPassword userEmail={user?.email} setToast={setToast} onPasswordChanged={handlePasswordChanged} />
        ) : null}
      </main>

      <Modal
        open={showFirstLoginPrompt}
        onClose={() => setShowFirstLoginPrompt(false)}
        icon={KeyRound}
        title="Change your temporary password"
        description="This is your first time signing in. Set your own password to keep your account secure."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowFirstLoginPrompt(false)}>Remind me later</Button>
            <Button
              data-autofocus
              onClick={() => {
                setShowFirstLoginPrompt(false)
                navigate('/account/password')
              }}
            >
              Change password
            </Button>
          </>
        }
      />

      <Modal
        open={showSubPrompt}
        onClose={dismissSubPrompt}
        icon={CreditCard}
        title="Your monthly subscription is due"
        description={
          subInfo.daysLeft > 0
            ? `Your plan is PKR 7,000 per month. You have ${days(subInfo.daysLeft)} left before your account locks.`
            : 'Your plan is PKR 7,000 per month. Pay now to keep using search, WhatsApp and messages.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={dismissSubPrompt}>Remind me later</Button>
            <Button data-autofocus loading={paying} onClick={startPay}>{paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}</Button>
          </>
        }
      />

      <Modal
        open={showWhatsappModal && !showFirstLoginPrompt && !showSubPrompt}
        onClose={() => setShowWhatsappModal(false)}
        icon={QrCode}
        title="Connect WhatsApp to search"
        description="Datalou finds listings in your WhatsApp groups. Scan a QR code with your phone to link your account."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowWhatsappModal(false)}>Later</Button>
            <Button
              data-autofocus
              onClick={() => {
                setShowWhatsappModal(false)
                navigate('/whatsapp')
              }}
            >
              Connect WhatsApp
            </Button>
          </>
        }
      />
    </AppShell>
  )
}

export default UserDashboard
