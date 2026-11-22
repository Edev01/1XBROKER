import { useState, useEffect, useCallback, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { io } from 'socket.io-client'
import { qrApi, getLoggedInUserId, isWhatsAppConnected, extractWhatsAppHealth, needsWhatsAppRelink } from '../../api'

const LIVE_API = 'https://pension-claimed-combining-affiliate.trycloudflare.com'
const configuredApi = String(import.meta.env.VITE_SCRAPPER_URL || '').replace(/\/$/, '')
const SOCKET_BASE_URL = configuredApi && !configuredApi.includes('mostly-absolute-shareware-constitution')
  ? configuredApi
  : LIVE_API

const STATUS = {
  LOADING: 'loading',
  READY: 'ready',
  CONNECTED: 'connected',
  ERROR: 'error'
}

// Format relative time (e.g. "Just now", "25s ago", "5m ago")
const formatRelativeTime = (dateStr) => {
  if (!dateStr) return 'Recently'
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return 'Recently'

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 5) return 'Just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  return date.toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })
}

const mapReadyStateToStatus = (ready) => {
  if (!ready) return STATUS.LOADING
  if (ready.connected || ready.displayStatus === 'connected') return STATUS.CONNECTED
  if (ready.qrCode || ready.displayStatus === 'ready') return STATUS.READY
  return STATUS.LOADING
}

const getInitialQrState = () => {
  const ready = qrApi.getReadyState(getLoggedInUserId())
  return {
    ready,
    status: mapReadyStateToStatus(ready),
    qrData: ready?.qrCode || null,
    qrMeta: ready?.qrMeta || null,
    connectionDetails: ready?.connectionDetails || null,
  }
}

const QRConnect = ({ onConnectionChange }) => {
  const initialState = getInitialQrState()
  const [status, setStatus] = useState(initialState.status)
  const [qrData, setQrData] = useState(initialState.qrData)
  const [qrMeta, setQrMeta] = useState(initialState.qrMeta)
  const [connectionDetails, setConnectionDetails] = useState(initialState.connectionDetails)
  const [checkingStatus, setCheckingStatus] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [lastUpdatedText, setLastUpdatedText] = useState('')
  const [socketConnected, setSocketConnected] = useState(false)
  const [relinking, setRelinking] = useState(false)

  const isInitialFetch = useRef(initialState.status === STATUS.LOADING)
  const statusRef = useRef(initialState.status)
  const releasedClaimRef = useRef(false)
  const connectionDetailsRef = useRef(initialState.connectionDetails)

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    connectionDetailsRef.current = connectionDetails
  }, [connectionDetails])

  const scrapeHealth = extractWhatsAppHealth(connectionDetails)
  const showScrapeRelinkBanner = needsWhatsAppRelink(connectionDetails)

  const mergeConnectionDetails = useCallback((incoming) => {
    if (!incoming || typeof incoming !== 'object') return
    const next = { ...(connectionDetailsRef.current || {}), ...incoming }
    setConnectionDetails(next)
    connectionDetailsRef.current = next
  }, [])

  // Claim waiting slot on open; release on leave / tab close (waiting only — linked stays)
  useEffect(() => {
    const userId = getLoggedInUserId()
    if (!userId) return undefined

    releasedClaimRef.current = false
    console.log('[QRConnect] opened — claiming session', { userId })
    qrApi.claimSession({ userId }).catch(() => {})

    const releaseClaim = (keepalive = false) => {
      if (releasedClaimRef.current) return
      if (statusRef.current === STATUS.CONNECTED) {
        console.log('[QRConnect] leave skipped release — already linked', { userId })
        return
      }
      releasedClaimRef.current = true
      console.log('[QRConnect] leaving — releasing waiting claim', { userId, keepalive })
      qrApi.releaseSession({ userId, keepalive })
    }

    const onPageHide = () => releaseClaim(true)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      window.removeEventListener('pagehide', onPageHide)
      releaseClaim(false)
    }
  }, [])

  const applyReadyState = useCallback((ready) => {
    if (!ready) return false

    if (ready.connectionDetails) {
      setConnectionDetails(ready.connectionDetails)
    }

    if (ready.connected) {
      setStatus(STATUS.CONNECTED)
      setQrData(null)
      setErrorMsg('')
      onConnectionChange?.(true)
      isInitialFetch.current = false
      return true
    }

    onConnectionChange?.(false)

    if (ready.qrCode) {
      setQrData(ready.qrCode)
      if (ready.qrMeta) {
        setQrMeta(ready.qrMeta)
        setLastUpdatedText(formatRelativeTime(ready.qrMeta.createdAt))
      }
      setStatus(STATUS.READY)
      setErrorMsg('')
      isInitialFetch.current = false
      return true
    }

    return false
  }, [onConnectionChange])

  useEffect(() => {
    const ready = qrApi.getReadyState(getLoggedInUserId())
    if (applyReadyState(ready)) return undefined

    let active = true
    qrApi.warmQrSession({ userId: getLoggedInUserId(), force: false })
      .then((nextReady) => {
        if (active) applyReadyState(nextReady)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [applyReadyState])

  // 📡 Check Active WhatsApp Connection Status via GET /api/qr/connection-status?userId=...
  const checkConnectionStatus = useCallback(async () => {
    try {
      setCheckingStatus(true)
      const res = await qrApi.getConnectionStatus()
      const data = res?.data || res
      console.log('Active WhatsApp Connection Status:', data)
      mergeConnectionDetails(data)

      if (isWhatsAppConnected(data)) {
        setStatus(STATUS.CONNECTED)
        setQrData(null)
        setErrorMsg('')
        onConnectionChange?.(true)
        return true
      }
      onConnectionChange?.(false)
      return false
    } catch (err) {
      console.error('Error fetching connection status:', err.message)
      return false
    } finally {
      setCheckingStatus(false)
    }
  }, [onConnectionChange, mergeConnectionDetails])

  // 🔄 Fetch latest QR Code for logged-in user (Parallel execution for speed)
  const fetchQR = useCallback(async (silent = false) => {
    const ready = qrApi.getReadyState(getLoggedInUserId())
    if (!silent && applyReadyState(ready)) {
      return
    }

    if (!silent && isInitialFetch.current && !qrData) {
      setStatus(STATUS.LOADING)
    }

    const userId = getLoggedInUserId()
    const prefetchedBootstrap = !silent && isInitialFetch.current
      ? qrApi.consumePrefetchedBootstrap(userId)
      : null
    const preserveCurrentDisplay = (previousStatus) => (
      previousStatus === STATUS.CONNECTED || (previousStatus === STATUS.READY && qrData)
        ? previousStatus
        : STATUS.LOADING
    )

    // 🚀 Parallel check: Connection status + QR Code simultaneously
    setCheckingStatus(true)
    const [connectionResult, qrResult] = prefetchedBootstrap
      ? await Promise.all([
          prefetchedBootstrap.connectionResult,
          prefetchedBootstrap.qrResult,
        ])
      : await Promise.allSettled([
          qrApi.getConnectionStatus(),
          qrApi.getLatestQRResponse({ userId }),
        ])
    setCheckingStatus(false)

    // Process connection status first
    const connPayload = connectionResult.status === 'fulfilled' ? connectionResult.value : null
    const connData = connPayload?.data || connPayload
    if (connData) mergeConnectionDetails(connData)
    if (isWhatsAppConnected(connData)) {
      setStatus(STATUS.CONNECTED)
      setQrData(null)
      setErrorMsg('')
      onConnectionChange?.(true)
      isInitialFetch.current = false
      qrApi.cacheReadyFromResults(userId, connectionResult, qrResult)
      return
    }
    onConnectionChange?.(false)

    // Process QR result
    try {
      if (qrResult.status !== 'fulfilled' || !qrResult.value) {
        throw new Error('QR fetch failed')
      }

      const { status: resStatus, ok: resOk, json } = qrResult.value

      const rawDataCheck = Array.isArray(json?.data) ? json.data[0] : (json?.data || json)
      const hasQrUrl = !!(rawDataCheck?.url || rawDataCheck?.qr || json?.url || json?.qr)

      if (resStatus === 404 || json?.message === 'No fresh QR URL found') {
        isInitialFetch.current = false
        setStatus(preserveCurrentDisplay)
        return
      }

      if (json?.data?.status === 'waiting' && !hasQrUrl) {
        isInitialFetch.current = false
        setStatus(preserveCurrentDisplay)
        return
      }

      if (!resOk) throw new Error(json?.message || `Server error: ${resStatus}`)

      const rawData = Array.isArray(json?.data) ? json.data[0] : (json?.data || json)
      const qrCode = rawData?.url || rawData?.qr || json?.url || json?.qr || '';

      if (!qrCode) {
        isInitialFetch.current = false
        setStatus(preserveCurrentDisplay)
        return
      }

      const createdAt = rawData?.created_at || rawData?.createdAt || json?.created_at || new Date().toISOString()

      setQrData(qrCode)
      setQrMeta({
        createdAt,
        pageUrl: rawData?.page_url || rawData?.pageUrl || '',
        source: rawData?.source || 'API'
      })
      setLastUpdatedText(formatRelativeTime(createdAt))
      setStatus(STATUS.READY)
      setErrorMsg('')
      isInitialFetch.current = false
      qrApi.cacheReadyFromResults(userId, connectionResult, qrResult)
    } catch (err) {
      console.error('QR fetch error:', err.message)
      if (isInitialFetch.current && !qrData) {
        if (!err.message?.includes('404') && !err.message?.includes('fresh QR')) {
          setStatus(STATUS.ERROR)
          setErrorMsg(err.message || 'Failed to fetch QR code from backend')
        }
      }
    }
  }, [qrData, onConnectionChange, applyReadyState, mergeConnectionDetails])

  /** Unlink → waiting → claim → fetch QR (for needsRescan / Relink CTA). */
  const handleRelink = useCallback(async () => {
    const userId = getLoggedInUserId()
    if (!userId || relinking) return

    setRelinking(true)
    setErrorMsg('')
    try {
      await qrApi.resetWaiting({ userId })
      releasedClaimRef.current = false
      await qrApi.claimSession({ userId })
      onConnectionChange?.(false)
      setStatus(STATUS.LOADING)
      setQrData(null)
      mergeConnectionDetails({
        linked: false,
        whatsappConnected: false,
        scrapeOk: false,
        scraping: false,
        needsRescan: false,
        status: 'waiting',
        message: 'WhatsApp logged out — scan QR to reconnect',
      })
      await fetchQR(true)
    } catch (err) {
      console.error('Relink failed:', err)
      setErrorMsg(err.message || 'Failed to start relink — try again')
      setStatus((prev) => (prev === STATUS.LOADING ? STATUS.ERROR : prev))
    } finally {
      setRelinking(false)
    }
  }, [relinking, onConnectionChange, mergeConnectionDetails, fetchQR])

  // ⚡ Socket.IO live sync for real-time QR updates & connection events
  useEffect(() => {
    let socket;
    try {
      socket = io(SOCKET_BASE_URL, {
        transports: ['polling', 'websocket'],
        reconnection: true,
      })

      socket.on('connect', () => {
        setSocketConnected(true)
        try {
          const userId = getLoggedInUserId()
          if (userId) {
            console.log("Emitting join_user_room for userId:", userId)
            socket.emit("join_user_room", { userId })
          }
        } catch (err) {
          console.error("Error emitting join_user_room on connect:", err)
        }
      })

      socket.on('disconnect', () => {
        setSocketConnected(false)
      })

      // Listen for 'new_qr' event from backend
      socket.on('new_qr', (data) => {
        console.log("new_qr_data", data);

        const rawData = Array.isArray(data) ? data[0] : data
        const qrCode = typeof rawData === 'string'
          ? rawData
          : (rawData?.url || rawData?.qr || rawData?.data || '')

        if (qrCode) {
          setQrData(qrCode)
          const createdAt = rawData?.created_at || rawData?.createdAt || new Date().toISOString()
          const nextMeta = {
            createdAt,
            pageUrl: rawData?.page_url || rawData?.pageUrl || '',
            source: 'WebSocket Live'
          }
          setQrMeta(nextMeta)
          setLastUpdatedText(formatRelativeTime(createdAt))
          setStatus(STATUS.READY)
          setErrorMsg('')
          isInitialFetch.current = false
          const userId = getLoggedInUserId()
          if (userId) {
            qrApi.cacheReadyFromResults(
              userId,
              { status: 'fulfilled', value: connectionDetails },
              {
                status: 'fulfilled',
                value: {
                  status: 200,
                  ok: true,
                  json: { data: { url: qrCode, created_at: createdAt } },
                },
              }
            )
          }
        }
      })

      // Listen for 'qr_disappeared' or 'whatsapp_connected' events
      socket.on('qr_disappeared', () => {
        console.log("qr_disappeared event received");
        checkConnectionStatus()
      })

      socket.on('whatsapp_connected', (data) => {
        console.log("whatsapp_connected event received:", data);
        if (data && typeof data === 'object') mergeConnectionDetails(data)
        checkConnectionStatus()
      })

      // Bigger connection payload + scrape_health (same shape) — update banner live
      const onScrapeStatus = (data) => {
        console.log('scrape/connection status socket:', data)
        if (!data || typeof data !== 'object') return
        mergeConnectionDetails(data)
        if (isWhatsAppConnected(data)) {
          setStatus(STATUS.CONNECTED)
          setQrData(null)
          setErrorMsg('')
          onConnectionChange?.(true)
        } else if (data.linked === false || data.whatsappConnected === false) {
          onConnectionChange?.(false)
        }
      }
      socket.on('whatsapp_connection_status', onScrapeStatus)
      socket.on('scrape_health', onScrapeStatus)
    } catch (e) {
      console.error('Socket initialization error:', e)
    }

    return () => {
      if (socket) socket.disconnect()
    }
  }, [checkConnectionStatus, mergeConnectionDetails, onConnectionChange])

  // ⚡ Adaptive fast polling: Every 1.2s when waiting for QR, 6s when already displayed
  useEffect(() => {
    let cancelled = false
    let timer
    const pollSpeed = status === STATUS.LOADING ? 1200 : 6000

    const poll = async () => {
      try {
        await fetchQR(!isInitialFetch.current)
      } finally {
        if (!cancelled) timer = setTimeout(poll, pollSpeed)
      }
    }

    if (isInitialFetch.current) {
      poll()
    } else {
      timer = setTimeout(poll, pollSpeed)
    }

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [fetchQR, status])

  // Update relative time readout every 5 seconds
  useEffect(() => {
    if (!qrMeta?.createdAt) return
    const timer = setInterval(() => {
      setLastUpdatedText(formatRelativeTime(qrMeta.createdAt))
    }, 5000)
    return () => clearInterval(timer)
  }, [qrMeta?.createdAt])

  const activePhone = connectionDetails?.boundPhone || (connectionDetails?.whatsappJid ? connectionDetails.whatsappJid.replace('@c.us', '') : '')
  const activeJid = connectionDetails?.boundWhatsappJid || connectionDetails?.whatsappJid || ''

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
      {/* Page header */}
      <div className="mb-5 sm:mb-6">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">WhatsApp Connection</h1>
          {status === STATUS.CONNECTED && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Active
            </span>
          )}
          {status === STATUS.READY && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
              <span className={`h-1.5 w-1.5 rounded-full ${socketConnected ? 'animate-ping bg-emerald-500' : 'bg-amber-500'}`} />
              Awaiting scan
            </span>
          )}
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {status === STATUS.CONNECTED
            ? (showScrapeRelinkBanner
              ? 'WhatsApp is linked, but new messages may not be saving — relink to restore scraping.'
              : 'Your WhatsApp account is active and connected.')
            : 'Connect your WhatsApp account by scanning the QR code below.'}
        </p>
      </div>

      {showScrapeRelinkBanner && (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Scraping needs attention</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300/90">
              {scrapeHealth.message
                || 'WhatsApp looks linked, but new messages are not being saved. Unlink and scan QR again.'}
            </p>
            {scrapeHealth.workerStatus && scrapeHealth.workerStatus !== 'unknown' && (
              <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                Worker: {scrapeHealth.workerStatus}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleRelink}
            disabled={relinking}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-500 disabled:opacity-60"
          >
            {relinking ? 'Starting relink…' : 'Relink WhatsApp'}
          </button>
        </div>
      )}

      {/* Main panel */}
      <div className="overflow-hidden rounded-2xl border border-ps bg-ps-surface shadow-sm dark:border-slate-700">

        {/* ── LOADING ── */}
        {status === STATUS.LOADING && (
          <div className="grid animate-pulse gap-0 lg:grid-cols-12">
            <div className="flex flex-col items-center justify-center border-b border-ps p-8 lg:col-span-5 lg:border-b-0 lg:border-r dark:border-slate-700">
              <div className="mb-4 h-6 w-36 rounded-full bg-slate-200 dark:bg-slate-700" />
              <div className="flex h-[252px] w-[252px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/50">
                <div className="mb-2 h-12 w-12 text-slate-300 dark:text-slate-600">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75v-.75zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h3v3h-3v-3zM13.5 19.5h3v.75h-3v-.75zM19.5 13.5h.75v3h-.75v-3zM16.5 16.5h3v3h-3v-3zM19.5 19.5h.75v.75h-.75v-.75z" />
                  </svg>
                </div>
                <div className="mb-1.5 h-3 w-28 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-2 w-20 rounded bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
            <div className="flex flex-col justify-center gap-3 p-6 lg:col-span-7 lg:p-8">
              <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-3 w-full max-w-sm rounded bg-slate-200 dark:bg-slate-700" />
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="col-span-2 h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
              </div>
            </div>
          </div>
        )}

        {/* ── CONNECTED ── */}
        {status === STATUS.CONNECTED && (
          <div className="grid gap-0 lg:grid-cols-12">
            {/* Status hero */}
            <div className="flex flex-col justify-between border-b border-ps bg-emerald-600 p-6 text-white lg:col-span-4 lg:border-b-0 lg:border-r lg:border-emerald-500/30 dark:border-slate-700 sm:p-7">
              <div>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                  <svg className="h-7 w-7" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                  </svg>
                </div>
                <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-100">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                  {showScrapeRelinkBanner ? 'Linked · scrape unhealthy' : 'Active WhatsApp Connected'}
                </p>
                <h2 className="text-xl font-extrabold leading-snug tracking-tight sm:text-2xl">
                  {showScrapeRelinkBanner ? 'WhatsApp Linked — Relink Needed' : 'WhatsApp Linked Successfully!'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-emerald-100">
                  {connectionDetails?.message || 'Your device is actively synced and scraping messages in real-time.'}
                </p>
              </div>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row lg:flex-col">
                <button
                  type="button"
                  onClick={checkConnectionStatus}
                  disabled={checkingStatus}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white/15 px-4 text-xs font-bold text-white transition hover:bg-white/25 disabled:opacity-60"
                >
                  <svg className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Check Status
                </button>
                <button
                  type="button"
                  onClick={handleRelink}
                  disabled={relinking}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/30 bg-transparent px-4 text-xs font-bold text-white transition hover:bg-white/10 disabled:opacity-60"
                >
                  {relinking ? 'Relinking…' : 'Relink QR'}
                </button>
              </div>
            </div>

            {/* Account details collage */}
            <div className="p-5 sm:p-6 lg:col-span-8 lg:p-7">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Active WhatsApp Account Details
              </p>
 <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
 {activePhone && (
 <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">Bound Number</p>
 <p className="mt-1 break-all font-mono text-sm font-bold text-slate-800 dark:text-slate-100">+{activePhone}</p>
 </div>
 )}
 <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">Connection Status</p>
 <p className={`mt-1 text-sm font-bold ${showScrapeRelinkBanner ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
 {connectionDetails?.status || 'Connected'}
 </p>
 </div>
 <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">Scrape Health</p>
 <p className={`mt-1 text-sm font-bold ${scrapeHealth.scrapeOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
 {scrapeHealth.scrapeOk ? 'Saving messages' : 'Not saving messages'}
 </p>
 </div>
 {scrapeHealth.workerStatus && (
 <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">Worker Status</p>
 <p className="mt-1 text-sm font-bold capitalize text-slate-700 dark:text-slate-200">{scrapeHealth.workerStatus}</p>
 </div>
 )}
 {connectionDetails?.userId && (
 <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">User ID</p>
 <p className="mt-1 font-mono text-sm font-bold text-slate-700 dark:text-slate-200">#{connectionDetails.userId}</p>
 </div>
 )}
 {activeJid && (
 <div className="rounded-2xl border border-dashed border-slate-200 bg-transparent p-3.5 sm:col-span-2 dark:border-slate-600">
 <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">WhatsApp JID</p>
 <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-slate-500 dark:text-slate-400" title={activeJid}>{activeJid}</p>
 </div>
 )}
 </div>
            </div>
          </div>
        )}

        {/* ── READY (QR) ── */}
        {status === STATUS.READY && qrData && (
          <div className="grid gap-0 lg:grid-cols-12">
            {/* QR focus */}
            <div className="flex flex-col items-center justify-center border-b border-ps bg-emerald-600 p-6 text-white dark:border-slate-700 lg:col-span-5 lg:border-b-0 lg:border-r lg:border-emerald-500/30 sm:p-8">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1">
                <span className={`h-2 w-2 rounded-full ${socketConnected ? 'animate-ping bg-white' : 'bg-amber-300'}`} />
                <span className="text-xs font-bold text-white">
                  {socketConnected ? 'WebSocket Live Sync' : 'Live Sync Active'}
                </span>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white p-4 shadow-sm">
                {typeof qrData === 'string' && qrData.startsWith('data:image') ? (
                  <img
                    src={qrData}
                    alt="WhatsApp QR code"
                    width={220}
                    height={220}
                    className="h-[220px] w-[220px] object-contain"
                  />
                ) : (
                  <QRCodeSVG
                    value={qrData}
                    size={220}
                    bgColor="#ffffff"
                    fgColor="#0f172a"
                    level="M"
                  />
                )}
              </div>
              <div className="mt-4 flex items-center gap-3">
                <p className="text-[11px] text-emerald-100">
                  Last updated: <span className="font-semibold text-white">{lastUpdatedText}</span>
                </p>
                <button
                  type="button"
                  onClick={() => fetchQR(false)}
                  className="text-xs font-bold text-white underline hover:text-emerald-100"
                >
                  ↻ Refresh
                </button>
              </div>
            </div>

            {/* How to connect + info — stays white */}
            <div className="flex flex-col justify-center bg-ps-surface p-5 sm:p-6 lg:col-span-7 lg:bg-transparent lg:p-8">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Scan to link WhatsApp</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Use your phone to scan this code and connect your account.
              </p>

              <ol className="mt-5 space-y-3">
                {[
                  'Open WhatsApp on your phone',
                  'Go to Linked Devices',
                  'Tap Link a Device and scan this QR',
                ].map((step, i) => (
                  <li key={step} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-sm font-medium text-slate-700 dark:text-slate-200">{step}</span>
                  </li>
                ))}
              </ol>

              <p className="mt-4 text-xs font-bold text-slate-700 dark:text-slate-300">
                Open WhatsApp › Linked Devices › Link a Device
              </p>

              {connectionDetails?.message && (
                <p className="mt-3 rounded-xl border border-slate-100 bg-ps-input/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  ℹ️ {connectionDetails.message}
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── ERROR ── */}
        {status === STATUS.ERROR && (
          <div className="flex flex-col items-center px-6 py-12 text-center sm:px-10">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40">
              <svg className="h-7 w-7 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="text-sm font-bold text-rose-600 dark:text-rose-400">Server Connection Failed</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{errorMsg}</p>
            <button
              type="button"
              onClick={() => fetchQR(false)}
              className="mt-5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
            >
              Retry Connection
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default QRConnect
