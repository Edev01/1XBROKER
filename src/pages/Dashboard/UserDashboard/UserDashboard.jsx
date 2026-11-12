import { useState, useEffect, useCallback, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import Sidebar from '../../../components/Sidebar/Sidebar'
import PropertyFilters, { DEFAULT_FILTERS } from '../../../components/PropertyFilters/PropertyFilters'
import QRConnect from '../../../components/QRConnect/QRConnect'
import Header from '../../../components/Header/Header'
import ScrapedChats from '../../../components/ScrapedChats/ScrapedChats'
import ResetPassword from '../../../components/ResetPassword/ResetPassword'
import Complaints from '../../../components/Complaints/Complaints'
import FavoritesPage from '../../../components/Favorites/FavoritesPage'
import Results from '../../Results/Results'
import { qrApi, scrapedChatsApi, isWhatsAppConnected, billingApi } from '../../../api'
import { getSubscriptionInfo } from '../../../utils/subscription'
import propsyncLogo from '../../../assets/propsync-logo.png'

const ExpiredSubscriptionOverlay = ({ user, subInfo, setToast }) => {
 const [paying, setPaying] = useState(false)
 const pay = async () => {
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
 return (
 <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
 <div className="w-20 h-20 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center mb-6 shadow-inner text-rose-500">
 <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
 </svg>
 </div>

 <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-2">
 Payment required
 </h2>

 <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
 Your PropSync account is signed in, but search, WhatsApp, and chats stay locked until you subscribe for this month
 {subInfo.endDateStr ? <> (grace ended {subInfo.endDateStr})</> : null}.
 Monthly plan is <strong className="text-slate-700 dark:text-slate-200">PKR 7,000</strong>.
 </p>

 <div className="bg-ps-surface border border-slate-200 dark:border-slate-700 rounded-2xl p-5 max-w-sm w-full mb-6 text-left space-y-2.5 text-xs shadow-sm">
 <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
 <span>Account User:</span>
 <span className="font-bold text-slate-800 dark:text-slate-200">{user?.fullName || user?.name || user?.email}</span>
 </div>
 <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
 <span>Plan Name:</span>
 <span className="font-bold text-slate-800 dark:text-slate-200">PKR 7,000 / month</span>
 </div>
 <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
 <span>Access Status:</span>
 <span className="font-bold text-rose-500 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-900/50">{subInfo.status || 'Unpaid'}</span>
 </div>
 </div>

 <button
 onClick={pay}
 disabled={paying}
 className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold text-xs hover:shadow-lg hover:shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer shadow-md flex items-center gap-2 disabled:opacity-60"
 >
 {paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}
 </button>
 </div>
 )
}

const USER_NAV = [
 { id: 'search', label: 'Search Properties', icon: 'home' },
 { id: 'connect', label: 'WhatsApp Connect', icon: 'qr' },
 { id: 'scrapedChats', label: 'Scraped Chats', icon: 'messages' },
 { id: 'saved', label: 'Favorites', icon: 'heart' },
 { id: 'flaggedPrices', label: 'Flagged Prices', icon: 'flag' },
 { id: 'complaints', label: 'Complaints', icon: 'complain' },
 { id: 'resetPassword', label: 'Reset Password', icon: 'key' },
]

const isFirstLoginUser = (user) => (
 user?.is_first_login === true ||
 user?.is_first_login === 1 ||
 user?.is_first_login === '1' ||
 user?.is_first_login === 'true' ||
 user?.isFirstLogin === true
)

const FirstLoginPasswordModal = ({ onChangePassword, onDismiss }) => (
 <div
 className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
 role="dialog"
 aria-modal="true"
 aria-labelledby="first-login-title"
 aria-describedby="first-login-description"
 >
 <div className="w-full max-w-md rounded-2xl border border-ps bg-ps-surface p-6 shadow-2xl dark:border-slate-700 sm:p-7">
 <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
 <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 11-4 0 2 2 0 014 0zm4 2a7 7 0 11-13.95 1M15 14l2 2 4-4" />
 </svg>
 </div>

 <h2 id="first-login-title" className="text-xl font-black text-slate-900 dark:text-white">
 Change Your Temporary Password
 </h2>
 <p id="first-login-description" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
 This is your first login. For account security, open Reset Password, enter your current password, and set a new password.
 </p>

 <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
 <button
 type="button"
 onClick={onDismiss}
 className="px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
 >
 Remind Me Later
 </button>
 <button
 type="button"
 onClick={onChangePassword}
 className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-600"
 >
 <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
 </svg>
 Change Password
 </button>
 </div>
 </div>
 </div>
)


const SubscriptionDueModal = ({ subInfo, paying, onPay, onDismiss }) => (
 <div
 className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
 role="dialog"
 aria-modal="true"
 aria-labelledby="subscription-due-title"
 aria-describedby="subscription-due-description"
 >
 <div className="w-full max-w-md rounded-2xl border border-ps bg-ps-surface p-6 shadow-2xl dark:border-slate-700 sm:p-7">
 <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
 <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 </div>

 <h2 id="subscription-due-title" className="text-xl font-black text-slate-900 dark:text-white">
 Monthly subscription due
 </h2>
 <p id="subscription-due-description" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
 Your monthly PropSync plan (<strong className="font-bold text-slate-800 dark:text-slate-100">PKR 7,000</strong>) needs renewal.
 {subInfo.daysLeft > 0 ? (
 <> You have <strong className="font-bold text-amber-700 dark:text-amber-300">{subInfo.daysLeft} grace day{subInfo.daysLeft === 1 ? '' : 's'} left</strong> before the portal locks — recharge to keep using the system.</>
 ) : (
 <> Recharge now to keep using search, WhatsApp, and chats.</>
 )}
 </p>

 <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
 <button
 type="button"
 onClick={onDismiss}
 className="px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
 >
 Remind Me Later
 </button>
 <button
 type="button"
 onClick={onPay}
 disabled={paying}
 className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-60"
 >
 {paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}
 </button>
 </div>
 </div>
 </div>
)

const WhatsAppRequiredModal = ({ onConnect, onDismiss }) => (
 <div
 className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
 role="dialog"
 aria-modal="true"
 aria-labelledby="whatsapp-required-title"
 aria-describedby="whatsapp-required-description"
 >
 <div className="w-full max-w-md rounded-2xl border border-ps bg-ps-surface p-6 shadow-2xl dark:border-slate-700 sm:p-7">
 <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
 <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
 <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
 </svg>
 </div>

 <h2 id="whatsapp-required-title" className="text-xl font-black text-slate-900 dark:text-white">
 Scan QR Code to Search Properties
 </h2>
 <p id="whatsapp-required-description" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
 Your WhatsApp is not connected. Link your WhatsApp account by scanning the QR code to start searching property listings from scraped chats.
 </p>

 <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
 <button
 type="button"
 onClick={onDismiss}
 className="px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
 >
 Later
 </button>
 <button
 type="button"
 onClick={onConnect}
 className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-600"
 >
 <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
 </svg>
 Scan QR Code
 </button>
 </div>
 </div>
 </div>
)

const UserDashboard = ({ user, onUserUpdate, onSignOut, setToast, theme, setTheme }) => {
 const location = useLocation()
 const [activeTab, setActiveTab] = useState(() => {
 return localStorage.getItem('user_active_tab') || 'scrapedChats'
 })
 const [sidebarOpen, setSidebarOpen] = useState(false)
 const [searchAdvancedOpen, setSearchAdvancedOpen] = useState(false)
 const handleSearchAdvancedChange = useCallback((open) => {
  setSearchAdvancedOpen(Boolean(open))
 }, [])
 const [showFirstLoginPrompt, setShowFirstLoginPrompt] = useState(() => isFirstLoginUser(user))
 const [whatsappConnected, setWhatsappConnected] = useState(user?.whatsappConnected ?? null)
 const [showWhatsappModal, setShowWhatsappModal] = useState(false)
 const [showSubscriptionPrompt, setShowSubscriptionPrompt] = useState(() => {
  try {
   return sessionStorage.getItem('propsync_sub_prompt_dismissed') !== '1'
  } catch {
   return true
  }
 })
 const [filters, setFilters] = useState(() => {
 const saved = localStorage.getItem('property_search_filters')
 if (saved) {
 try {
 const parsed = JSON.parse(saved)
 const merged = { ...DEFAULT_FILTERS, ...parsed }
 // Migrate old "All" area unit → Sq. Ft. (area range needs a concrete unit)
 if (!merged.areaUnit || merged.areaUnit === 'All') merged.areaUnit = 'Sq. Ft.'
 return merged
 } catch {
 return DEFAULT_FILTERS
 }
 }
 return DEFAULT_FILTERS
 })
 // Keep filters + results on the same dashboard search screen
 const [committedFilters, setCommittedFilters] = useState(null)
 const hasSearchResults = Boolean(committedFilters)
 const searchScrollRef = useRef(null)

 const subInfo = getSubscriptionInfo(user)
 const [paying, setPaying] = useState(false)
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
 localStorage.setItem('user_active_tab', activeTab)
 if (activeTab !== 'search') {
  setSearchAdvancedOpen(false)
  // Keep committedFilters so Search ↔ Favorites stay synced (status / heart).
 }
 }, [activeTab])

 useEffect(() => {
 localStorage.setItem('property_search_filters', JSON.stringify(filters))
 }, [filters])

 // Deep-link from old /results route → stay on dashboard search with results
 useEffect(() => {
  const incoming = location.state?.filters
  if (!incoming || typeof incoming !== 'object') return
  const normalized = {
   ...DEFAULT_FILTERS,
   ...incoming,
   status: incoming?.status || 'ALL',
   sortBy: incoming?.sortBy || 'Newest First',
  }
  setFilters(normalized)
  setCommittedFilters(normalized)
  setActiveTab('search')
 }, [location.state])

 useEffect(() => {
 if (isFirstLoginUser(user)) {
 setShowFirstLoginPrompt(true)
 }
 }, [user])

 useEffect(() => {
  let cancelled = false
  const applyBilling = (billing) => {
   if (!billing || cancelled) return
   onUserUpdate?.((current) => {
    if (!current) return current
    // Don't let a stale unpaid /me response overwrite a fresher unlocked state
    // (common race right after Safepay return + webhook).
    const prev = current.billing
    if (
     prev
     && (prev.allowed === true || String(prev.status || '').toLowerCase() === 'active')
     && billing.allowed === false
     && String(billing.status || '').toLowerCase() !== 'canceled'
    ) {
     return current
    }
    return { ...current, billing }
   })
  }
  const onEvent = (event) => applyBilling(event.detail)
  window.addEventListener('propsync-billing', onEvent)

  const params = new URLSearchParams(location.search || '')
  const billingFlag = String(params.get('billing') || '').toLowerCase()
  const fromCheckout =
   billingFlag === 'success'
   || params.has('tracker')
   || params.has('token')

  const syncBilling = async () => {
   if (fromCheckout && billingFlag !== 'cancel') {
    try {
     const confirmed = await billingApi.confirm({
      tracker: params.get('tracker') || params.get('token') || '',
      reference: params.get('order_id') || params.get('reference') || '',
     })
     applyBilling(confirmed?.data || confirmed)
    } catch (_) {
     // Webhook may already have marked paid — fall through to polling /me.
    }

    let unlocked = false
    for (let i = 0; i < 8 && !cancelled; i += 1) {
     try {
      const me = await billingApi.me()
      const billing = me?.data || me
      applyBilling(billing)
      if (
       billing?.allowed === true
       || String(billing?.status || '').toLowerCase() === 'active'
       || billing?.paywall === false
      ) {
       unlocked = true
       break
      }
     } catch (_) { /* retry */ }
     await new Promise((r) => setTimeout(r, 900))
    }

    if (!cancelled && unlocked) {
     setToast?.({ type: 'success', message: 'Payment received. Portal unlocked.' })
    }

    if (!cancelled && typeof window !== 'undefined' && window.history?.replaceState) {
     try {
      const url = new URL(window.location.href)
      ;['billing', 'tracker', 'token', 'reference', 'order_id'].forEach((k) => url.searchParams.delete(k))
      const qs = url.searchParams.toString()
      window.history.replaceState({}, '', `${url.pathname}${qs ? `?${qs}` : ''}${url.hash || ''}`)
     } catch (_) { /* ignore */ }
    }
    return
   }

   try {
    const me = await billingApi.me()
    applyBilling(me?.data || me)
   } catch (_) { /* ignore */ }
  }

  syncBilling()
  return () => {
   cancelled = true
   window.removeEventListener('propsync-billing', onEvent)
  }
 }, [onUserUpdate, location.search, setToast])

 useEffect(() => {
 if (!user?.id || user?.role === 'admin' || subInfo.isExpired) return

 qrApi.warmQrSession({ userId: user.id, force: false })
 scrapedChatsApi.prefetchMonitoredChats({ userId: user.id, force: false })
 scrapedChatsApi.prefetchAllChats({ userId: user.id, force: false })
 }, [user?.id, user?.role, subInfo.isExpired])

 useEffect(() => {
 if (!user?.id || user?.role === 'admin' || subInfo.isExpired) return

 let active = true

 const resolveConnection = async () => {
 try {
 const response = await qrApi.getPrefetchedConnectionStatus(user.id)
 if (!active) return
 const connected = isWhatsAppConnected(response)
 setWhatsappConnected(connected)
 onUserUpdate?.((currentUser) => currentUser ? { ...currentUser, whatsappConnected: connected } : currentUser)
 } catch {
 if (!active) return
 setWhatsappConnected(false)
 }
 }

 resolveConnection()

 return () => {
 active = false
 }
 }, [user?.id, user?.role, subInfo.isExpired, onUserUpdate])

 useEffect(() => {
 if (whatsappConnected === false && activeTab === 'search' && !subInfo.isExpired) {
 setShowWhatsappModal(true)
 }

 if (whatsappConnected) {
 setShowWhatsappModal(false)
 }
 }, [activeTab, whatsappConnected, subInfo.isExpired])

 const openWhatsappConnect = () => {
 setActiveTab('connect')
 setSidebarOpen(false)
 setShowWhatsappModal(false)
 }

 const openPasswordReset = () => {
 setActiveTab('resetPassword')
 setSidebarOpen(false)
 setShowFirstLoginPrompt(false)
 }

 const handlePasswordChanged = () => {
 setShowFirstLoginPrompt(false)
 onUserUpdate?.((currentUser) => currentUser ? {
 ...currentUser,
 is_first_login: false,
 isFirstLogin: false
 } : currentUser)
 }

 const handleSearch = (appliedFilters) => {
 const normalized = {
 ...DEFAULT_FILTERS,
 ...appliedFilters,
 status: appliedFilters?.status || 'ALL',
 sortBy: appliedFilters?.sortBy || 'Newest First',
 }
 setFilters(normalized)
 setCommittedFilters(normalized)
 try {
  localStorage.setItem('property_search_filters', JSON.stringify(normalized))
 } catch (_) {}
 }

 const clearSearchResults = useCallback(() => {
  setCommittedFilters(null)
 }, [])

 return (
 <div className="flex h-screen w-full bg-ps-page text-slate-800 dark:text-slate-100 overflow-hidden transition-colors">
 <Sidebar
 user={user}
 activeTab={activeTab}
 setActiveTab={setActiveTab}
 onSignOut={onSignOut}
 onPay={subInfo.canPay ? startPay : undefined}
 navItems={USER_NAV}
 isAdmin={false}
 isOpen={sidebarOpen}
 onClose={() => setSidebarOpen(false)}
 mobileDrawerFrom={activeTab === 'search' || activeTab === 'connect' || activeTab === 'scrapedChats' || activeTab === 'resetPassword' || activeTab === 'saved' || activeTab === 'flaggedPrices' || activeTab === 'complaints' ? 'right' : 'left'}
 overlayExpand={activeTab === 'connect' || activeTab === 'scrapedChats' || activeTab === 'resetPassword' || activeTab === 'saved' || activeTab === 'flaggedPrices' || activeTab === 'complaints'}
 theme={theme}
 setTheme={setTheme}
 />
 <div className={`flex-1 flex flex-col min-w-0 h-full overflow-hidden transition-colors ${activeTab === 'search' && !hasSearchResults ? 'bg-transparent' : 'bg-ps-page'}`}>
 {activeTab !== 'search' && activeTab !== 'connect' && activeTab !== 'scrapedChats' && activeTab !== 'resetPassword' && activeTab !== 'saved' && activeTab !== 'complaints' && (
 <Header 
 title={USER_NAV.find(n => n.id === activeTab)?.label}
 onMenuClick={() => setSidebarOpen(true)}
 user={user}
 />
 )}
 {(activeTab === 'scrapedChats' || activeTab === 'resetPassword' || activeTab === 'saved' || activeTab === 'complaints') && (
 <header className="sticky top-0 z-30 flex items-center border-b border-slate-200 bg-ps-surface/95 px-4 py-2.5 backdrop-blur-sm dark:border-slate-700 lg:hidden">
 <div className="w-9 shrink-0" aria-hidden="true" />
 <div className="flex flex-1 justify-center">
 <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1 shadow-sm">
 <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
 </div>
 </div>
 <button
 type="button"
 onClick={() => setSidebarOpen(true)}
 className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
 aria-label="Open menu"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
 </button>
 </header>
 )}
 {activeTab === 'connect' && (
 <header className="sticky top-0 z-30 flex items-center border-b border-slate-200 bg-ps-surface/95 px-4 py-2.5 backdrop-blur-sm dark:border-slate-700 lg:hidden">
 <div className="w-9 shrink-0" aria-hidden="true" />
 <div className="flex flex-1 justify-center">
 <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1 shadow-sm">
 <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
 </div>
 </div>
 <button
 type="button"
 onClick={() => setSidebarOpen(true)}
 className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
 aria-label="Open menu"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
 </button>
 </header>
 )}
 {activeTab === 'search' && (
 <div
 className={`z-30 flex items-center px-4 py-2.5 lg:hidden ${
 hasSearchResults
 ? 'border-b border-slate-200 bg-ps-surface dark:border-slate-700'
 : ''
 }`}
 >
 <div className="w-9 shrink-0" aria-hidden="true" />
 <div className="flex flex-1 justify-center">
 <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1 shadow-sm">
 <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
 </div>
 </div>
 <button
 type="button"
 onClick={() => setSidebarOpen(true)}
 className={`shrink-0 rounded-lg p-2 ${
 hasSearchResults
 ? 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
 : 'text-white/90 hover:bg-ps-surface/10'
 }`}
 aria-label="Open menu"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
 </button>
 </div>
 )}
 {subInfo.canPay && !subInfo.isExpired ? (
 <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-950/40">
  <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
   Subscription ending — {subInfo.daysLeft > 0 ? `${subInfo.daysLeft} grace day${subInfo.daysLeft === 1 ? '' : 's'} left` : 'grace ended'}. Recharge PKR 7,000 to keep using PropSync.
  </p>
  <button
   type="button"
   onClick={startPay}
   disabled={paying}
   className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
  >
   {paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}
  </button>
 </div>
 ) : null}
 <main
 ref={activeTab === 'search' ? searchScrollRef : undefined}
 className={`flex-1 min-h-0 ${
 activeTab === 'search'
 ? hasSearchResults
 ? 'overflow-y-auto overscroll-y-contain bg-ps-page'
 : searchAdvancedOpen
 ? 'flex flex-col overflow-y-auto bg-transparent'
 : 'flex flex-col overflow-hidden bg-transparent'
 : 'overflow-y-auto'
 }`}
 >
 {subInfo.isExpired && activeTab !== 'resetPassword' ? (
 <ExpiredSubscriptionOverlay user={user} subInfo={subInfo} setToast={setToast} />
 ) : null}
 {(activeTab === 'search' || hasSearchResults) && !subInfo.isExpired && (
 <div hidden={activeTab !== 'search'} className={activeTab === 'search' ? undefined : 'hidden'}>
 {activeTab === 'search' && (
 <div className={hasSearchResults ? 'w-full' : 'flex min-h-0 flex-1 flex-col'}>
 <PropertyFilters
 filters={filters}
 setFilters={setFilters}
 onSearch={handleSearch}
 onAdvancedChange={handleSearchAdvancedChange}
 compactHero={hasSearchResults}
 />
 </div>
 )}
 {hasSearchResults && (
 <Results
 embedded
 seedFilters={committedFilters}
 onClearResults={clearSearchResults}
 scrollParentRef={searchScrollRef}
 user={user}
 onSignOut={onSignOut}
 theme={theme}
 setTheme={setTheme}
 />
 )}
 </div>
 )}
 {!subInfo.isExpired && (
 <section hidden={activeTab !== 'connect'} aria-label="WhatsApp connection">
 <QRConnect onConnectionChange={setWhatsappConnected} />
 </section>
 )}
 {activeTab === 'scrapedChats' && !subInfo.isExpired && (
 <ScrapedChats setToast={setToast} onGoToConnect={() => setActiveTab('connect')} />
 )}
 {activeTab === 'resetPassword' && (
 <ResetPassword
 userEmail={user?.email}
 setToast={setToast}
 onPasswordChanged={handlePasswordChanged}
 />
 )}
 {activeTab === 'complaints' && !subInfo.isExpired && (
 <Complaints user={user} setToast={setToast} />
 )}
 <section hidden={activeTab !== 'saved' || subInfo.isExpired} aria-label="Favorites" className={activeTab === 'saved' && !subInfo.isExpired ? undefined : 'hidden'}>
 <FavoritesPage user={user} setToast={setToast} />
 </section>
 {activeTab === 'flaggedPrices' && !subInfo.isExpired && (
 <Results
  embedded
  seedFilters={{ ...DEFAULT_FILTERS, priceFlagged: true, status: 'ALL', sortBy: 'Newest First' }}
  user={user}
  onSignOut={onSignOut}
  theme={theme}
  setTheme={setTheme}
 />
 )}
 </main>
 </div>
 {showFirstLoginPrompt && (
 <FirstLoginPasswordModal
 onChangePassword={openPasswordReset}
 onDismiss={() => setShowFirstLoginPrompt(false)}
 />
 )}
 {!showFirstLoginPrompt && showSubscriptionPrompt && subInfo.canPay && !subInfo.isExpired && (
 <SubscriptionDueModal
 subInfo={subInfo}
 paying={paying}
 onPay={startPay}
 onDismiss={() => {
  try { sessionStorage.setItem('propsync_sub_prompt_dismissed', '1') } catch {}
  setShowSubscriptionPrompt(false)
 }}
 />
 )}
 {showWhatsappModal && (
 <WhatsAppRequiredModal
 onConnect={openWhatsappConnect}
 onDismiss={() => setShowWhatsappModal(false)}
 />
 )}
 </div>
 )
}

export default UserDashboard
