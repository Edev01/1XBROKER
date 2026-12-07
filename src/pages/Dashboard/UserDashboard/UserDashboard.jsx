import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CreditCard, Flag, Heart, KeyRound, LifeBuoy, MessagesSquare, QrCode, Search } from 'lucide-react'
import AppShell from '../../../components/layout/AppShell'
import PropertyFilters, { DEFAULT_FILTERS } from '../../../components/PropertyFilters/PropertyFilters'
import QRConnect from '../../../components/QRConnect/QRConnect'
import MessagesPage from '../../../features/messages/MessagesPage'
import HomeHeader from '../../../features/home/HomeHeader'
import { useHomeStats } from '../../../features/home/useHomeStats'
import ResetPassword from '../../../components/ResetPassword/ResetPassword'
import Complaints from '../../../components/Complaints/Complaints'
import FavoritesPage from '../../../components/Favorites/FavoritesPage'
import { Button, Modal, PageHeader } from '../../../components/ui'
import Results from '../../Results/Results'
import { billingApi, isWhatsAppConnected, qrApi, scrapedChatsApi } from '../../../api'
import { useBillingSync } from '../../../hooks/useBillingSync'
import { getSubscriptionInfo } from '../../../utils/subscription'

const PAGES = {
  '/search': 'Search',
  '/favourites': 'Favourites',
  '/flagged': 'Flagged prices',
  '/whatsapp': 'WhatsApp',
  '/messages': 'Messages',
  '/support': 'Support',
  '/account/password': 'Change password',
}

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
  const searchScrollRef = useRef(null)
  const [paying, setPaying] = useState(false)
  const [favouriteCount, setFavouriteCount] = useState(null)
  const mainRef = useRef(null)

  const subInfo = getSubscriptionInfo(user)
  const locked = subInfo.isExpired

  // Home figures load on the first visit to Search, not on every page
  const [visitedSearch, setVisitedSearch] = useState(onSearch)
  if (onSearch && !visitedSearch) setVisitedSearch(true)
  const homeStats = useHomeStats(visitedSearch && !locked)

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

  // Each page starts at the top
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [path])

  useEffect(() => {
    localStorage.setItem('property_search_filters', JSON.stringify(filters))
  }, [filters])

  // The old /results address can carry filters in its history state
  useEffect(() => {
    const incoming = location.state?.filters
    if (!incoming || typeof incoming !== 'object') return
    const normalized = withDefaults(incoming)
    setFilters(normalized)
    setCommittedFilters(normalized)
  }, [location.state])

  useEffect(() => {
    if (!user?.id || locked) return
    qrApi.warmQrSession({ userId: user.id, force: false })
    scrapedChatsApi.prefetchMonitoredChats({ userId: user.id, force: false })
    scrapedChatsApi.prefetchAllChats({ userId: user.id, force: false })
  }, [user?.id, locked])

  useEffect(() => {
    if (!user?.id || locked) return undefined
    let active = true
    qrApi.getPrefetchedConnectionStatus(user.id)
      .then((response) => {
        if (!active) return
        const connected = isWhatsAppConnected(response)
        setWhatsappConnected(connected)
        onUserUpdate?.((current) => (current ? { ...current, whatsappConnected: connected } : current))
      })
      .catch(() => {
        if (active) setWhatsappConnected(false)
      })
    return () => { active = false }
  }, [user?.id, locked, onUserUpdate])

  useEffect(() => {
    if (whatsappConnected) setShowWhatsappModal(false)
    else if (whatsappConnected === false && onSearch && !locked) setShowWhatsappModal(true)
  }, [onSearch, whatsappConnected, locked])

  const handlePasswordChanged = () => {
    setShowFirstLoginPrompt(false)
    onUserUpdate?.((current) => (current ? { ...current, is_first_login: false, isFirstLogin: false } : current))
  }

  const handleSearch = (applied) => {
    const normalized = withDefaults(applied)
    setFilters(normalized)
    setCommittedFilters(normalized)
  }

  const clearSearchResults = useCallback(() => setCommittedFilters(null), [])

  if (!pageTitle) {
    return <Navigate to={{ pathname: '/search', search: path === '/' ? location.search : '' }} state={location.state} replace />
  }

  const navGroups = [
    [
      // Choosing Search while already there starts a fresh search
      { to: '/search', label: 'Search', icon: Search, onSelect: onSearch ? clearSearchResults : undefined },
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
      home="/search"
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
        className={`min-h-0 flex-1 ${onSearch && committedFilters && !locked ? 'flex flex-col overflow-hidden' : path === '/messages' && !locked ? 'overflow-hidden' : 'overflow-y-auto'}`}
      >
        {locked && path !== '/account/password' ? (
          <PaymentRequired user={user} subInfo={subInfo} paying={paying} onPay={startPay} />
        ) : null}

        {!locked ? (
          <>
            <div className={onSearch ? (committedFilters ? 'flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden' : undefined) : 'hidden'}>
              {committedFilters ? null : <HomeHeader user={user} stats={homeStats} favouriteCount={favouriteCount} />}
              <PropertyFilters
                filters={filters}
                setFilters={setFilters}
                onSearch={handleSearch}
                compactHero={Boolean(committedFilters)}
                onClearResults={committedFilters ? clearSearchResults : undefined}
              />
              {committedFilters ? (
                <div ref={searchScrollRef} className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  <Results seedFilters={committedFilters} scrollParentRef={searchScrollRef} />
                </div>
              ) : null}
            </div>

            {/* Stays mounted: leaving this component releases the WhatsApp session */}
            <section hidden={path !== '/whatsapp'} aria-label="WhatsApp connection">
              <QRConnect onConnectionChange={setWhatsappConnected} />
            </section>

            <section hidden={path !== '/favourites'} aria-label="Favourites">
              <FavoritesPage user={user} setToast={setToast} onCount={setFavouriteCount} />
            </section>

            {path === '/messages' ? (
              <MessagesPage setToast={setToast} onGoToConnect={() => navigate('/whatsapp')} />
            ) : null}
            {path === '/support' ? <Complaints user={user} setToast={setToast} /> : null}
            {path === '/flagged' ? (
              <div className="page-enter">
                <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
                  <PageHeader title="Flagged prices" description="Listings whose price looks wrong. Check the original message before you share them." />
                </div>
                <Results seedFilters={FLAGGED_FILTERS} />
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
