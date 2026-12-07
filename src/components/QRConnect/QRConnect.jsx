import { useState, useEffect, useCallback, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { io } from 'socket.io-client'
import { qrApi, getLoggedInUserId, isWhatsAppConnected, extractWhatsAppHealth, needsWhatsAppRelink } from '../../api'
import { API_BASE_URL } from '../../config'
import { contactLabel } from '../../lib/contact'
import { forgetQrSession, leaveQrSession, openQrSession } from '../../lib/qrSession'
import { CircleCheck, RefreshCw, TriangleAlert, Smartphone } from 'lucide-react'
import { Badge, Button, Card, Notice, Page, PageHeader, SkeletonBlock } from '../ui'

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

/** The button waits: asking again makes the server start over. */
const LONG_WAIT_S = 60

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

const QRConnect = ({ onConnectionChange, onDetails }) => {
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
  const [waited, setWaited] = useState(0)
  const [answer, setAnswer] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState('')

  const isInitialFetch = useRef(initialState.status === STATUS.LOADING)
  const connectionDetailsRef = useRef(initialState.connectionDetails)

  useEffect(() => {
    connectionDetailsRef.current = connectionDetails
    if (connectionDetails) onDetails?.(connectionDetails)
  }, [connectionDetails, onDetails])

  const scrapeHealth = extractWhatsAppHealth(connectionDetails)
  const showScrapeRelinkBanner = needsWhatsAppRelink(connectionDetails)

  const mergeConnectionDetails = useCallback((incoming) => {
    if (!incoming || typeof incoming !== 'object') return
    const next = { ...(connectionDetailsRef.current || {}), ...incoming }
    setConnectionDetails(next)
    connectionDetailsRef.current = next
  }, [])

  const claim = useCallback(async () => {
    const userId = getLoggedInUserId()
    if (userId) setProblem(await openQrSession(userId))
  }, [])

  useEffect(() => {
    claim()
    return leaveQrSession
  }, [claim])

  useEffect(() => {
    if (status === STATUS.CONNECTED) forgetQrSession()
    if (status !== STATUS.LOADING) return undefined
    const started = Date.now()
    setWaited(0)
    const timer = setInterval(() => setWaited(Math.round((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [status, attempt])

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

      setAnswer(json?.message || json?.data?.message || json?.data?.status || '')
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
      setProblem(qrResult.reason?.message || err.message)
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
      forgetQrSession()
      setProblem(await openQrSession(userId))
      setAttempt((n) => n + 1)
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

  /** Starting again unlinks WhatsApp, so make sure it is not linked already. */
  const startAgain = async () => {
    try {
      if (isWhatsAppConnected(await qrApi.getConnectionStatus())) await checkConnectionStatus()
      else await handleRelink()
    } catch (err) {
      setErrorMsg(err.message || 'The server did not answer. Try again in a moment.')
    }
  }

  // ⚡ Socket.IO live sync for real-time QR updates & connection events
  useEffect(() => {
    let socket;
    try {
      socket = io(API_BASE_URL, {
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

  // Ask more often while waiting for a code. This runs only while the page is open.
  useEffect(() => {
    let cancelled = false
    let timer
    const pollSpeed = { [STATUS.LOADING]: 2500, [STATUS.CONNECTED]: 30000 }[status] || 6000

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

  const boundPhone = String(connectionDetails?.boundPhone || '').replace(/^\+/, '')
  const linkedNumber = boundPhone
    ? `+${boundPhone}`
    : contactLabel(connectionDetails?.boundWhatsappJid || connectionDetails?.whatsappJid)
  const connected = status === STATUS.CONNECTED

  return (
    <Page
      className="!max-w-5xl"
      header={(
        <PageHeader
          overlap
          icon={Smartphone}
          title="WhatsApp"
          description={connected ? 'Datalou reads new listings from the groups you monitor.' : 'Link your WhatsApp so Datalou can find listings in your groups.'}
          badge={connected
            ? <Badge tone={showScrapeRelinkBanner ? 'warning' : 'success'}>{showScrapeRelinkBanner ? 'Needs attention' : 'Connected'}</Badge>
            : status === STATUS.READY ? <Badge tone="info">Waiting for scan</Badge> : null}
        />
      )}
    >
      {showScrapeRelinkBanner ? (
        <Notice
          tone="warning"
          title="New messages are not being saved"
          className="mb-4"
          action={<Button size="sm" loading={relinking} onClick={handleRelink}>{relinking ? 'Starting…' : 'Relink WhatsApp'}</Button>}
        >
          {scrapeHealth.message || 'WhatsApp is linked but messages are not arriving. Relink it by scanning a new code.'}
        </Notice>
      ) : null}
      {errorMsg && status !== STATUS.ERROR ? <Notice tone="danger" title="That did not work" className="mb-4">{errorMsg}</Notice> : null}

      {connected ? (
        <Card className="animate-fadeIn shadow-xl">
          <div className="flex items-start gap-4 p-5 sm:p-6">
            {showScrapeRelinkBanner
              ? <TriangleAlert className="size-8 shrink-0 text-warning" strokeWidth={1.5} aria-hidden="true" />
              : <CircleCheck className="size-8 shrink-0 text-success-500 dark:text-success-300" strokeWidth={1.5} aria-hidden="true" />}
            <div>
              <h2 className="text-xl font-semibold">WhatsApp is linked</h2>
              <p className="mt-1 max-w-prose text-sm text-muted">
                {showScrapeRelinkBanner ? 'Relink it to start saving messages again.' : connectionDetails?.message || 'New messages from your groups are saved as they arrive.'}
              </p>
            </div>
          </div>
          <dl className="grid border-t border-line sm:grid-cols-2">
            {[
              ['Linked number', linkedNumber || 'Not available'],
              ['Message sync', scrapeHealth.scrapeOk ? 'Working' : 'Needs attention'],
            ].map(([label, value]) => (
              <div key={label} className="border-line p-5 max-sm:first:border-b sm:px-6 sm:first:border-r">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1 text-base font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-line p-5 sm:px-6">
            <Button variant="secondary" icon={RefreshCw} loading={checkingStatus} onClick={checkConnectionStatus}>Check connection</Button>
            <Button variant="ghost" loading={relinking} onClick={handleRelink}>Unlink and scan again</Button>
          </div>
        </Card>
      ) : status === STATUS.ERROR ? (
        <Notice tone="danger" title="The QR code could not be loaded" action={<Button size="sm" onClick={() => fetchQR(false)}>Try again</Button>}>
          {errorMsg}
        </Notice>
      ) : (
        <Card className="grid gap-8 shadow-xl p-5 sm:p-8 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-12">
          <div className="mx-auto text-center">
            <div className="relative rounded-2xl border border-line bg-white p-4">
              {status === STATUS.READY && qrData ? (
                String(qrData).startsWith('data:image')
                  ? <img src={qrData} alt="QR code for linking WhatsApp" width={240} height={240} className="size-60 animate-fadeIn object-contain" />
                  : <QRCodeSVG value={qrData} size={240} bgColor="#ffffff" fgColor="#04132d" level="M" title="QR code for linking WhatsApp" className="animate-fadeIn" />
              ) : (
                <div role="status" className="relative flex size-60 items-center justify-center">
                  <SkeletonBlock className="absolute inset-0 !bg-brand-100" />
                  <span className="relative text-sm text-steel">Preparing your code…</span>
                </div>
              )}
            </div>
            {status === STATUS.LOADING && (problem || waited >= 5) ? (
              <div className="mt-4 max-w-68 animate-fadeIn text-left text-sm">
                <p className="font-medium text-ink" role="status">{problem ? 'The server could not start your session' : waited < LONG_WAIT_S ? 'Starting WhatsApp on the server' : 'This is taking longer than it should'}</p>
                <p className="mt-1 text-muted">
                  {problem ? `It answered: ${problem}` : waited < LONG_WAIT_S ? 'The code appears here by itself. Please keep this page open.' : 'The server accepted the request but has not sent a code.'}
                </p>
                <p className="mt-1 tabular-nums text-muted">Waiting for {waited} seconds{answer && !problem ? `. Last answer: ${answer}` : ''}</p>
                {problem || waited >= LONG_WAIT_S ? <Button size="sm" variant="secondary" className="mt-3" loading={relinking} onClick={startAgain}>Start again</Button> : null}
              </div>
            ) : null}
            {status === STATUS.READY ? (
              <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted">
                {socketConnected ? 'Updates by itself' : `Updated ${lastUpdatedText.toLowerCase()}`}
                <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => fetchQR(true)}>Refresh</Button>
              </p>
            ) : null}
          </div>
          <div>
            <h2 className="text-xl font-semibold">Scan the code with your phone</h2>
            <ol className="mt-5 space-y-5">
              {[
                ['Open WhatsApp on your phone', 'Use the number that is in your property groups.'],
                ['Open Linked devices', 'On Android, use the three-dot menu. On iPhone, open Settings.'],
                ['Choose Link a device and scan', 'Point the camera at the code. This page updates when it is linked.'],
              ].map(([step, detail], index) => (
                <li key={step} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white" aria-hidden="true">{index + 1}</span>
                  <div>
                    <p className="text-base font-medium">{step}</p>
                    <p className="mt-0.5 text-sm text-muted">{detail}</p>
                  </div>
                </li>
              ))}
            </ol>
            {connectionDetails?.message ? <p className="mt-6 border-t border-line pt-4 text-sm text-muted">{connectionDetails.message}</p> : null}
          </div>
        </Card>
      )}
    </Page>
  )
}

export default QRConnect
