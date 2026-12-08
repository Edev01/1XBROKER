import { API_BASE_URL as BASE_URL } from '../config'
import { withRetry } from '../lib/retry'

export const API_ENDPOINTS = {
 adminSignup: `${BASE_URL}/api/auth/admin/signup`,
 login: `${BASE_URL}/api/auth/login`,
 logout: `${BASE_URL}/api/auth/logout`,
 resetPassword: `${BASE_URL}/api/auth/reset-password`,
 users: `${BASE_URL}/api/users`,
 qrLatest: `${BASE_URL}/api/qr/latest`,
 qrConnectionStatus: `${BASE_URL}/api/qr/connection-status`,
 qrClaim: `${BASE_URL}/api/qr/claim`,
 qrRelease: `${BASE_URL}/api/qr/release`,
 qrResetWaiting: `${BASE_URL}/api/qr/reset-waiting`,
 scrapedChats: `${BASE_URL}/api/scraped-chats`,
 scrapedChatMessages: `${BASE_URL}/api/scraped-chats/messages`,
 scrapedChatsMonitor: `${BASE_URL}/api/scraped-chats/monitor`,
 scrapedChatsMonitored: `${BASE_URL}/api/scraped-chats/monitored`,
 scrapedChatsDelete: `${BASE_URL}/api/scraped-chats/delete`,
 scrapedChatsStats: `${BASE_URL}/api/scraped-chats/stats`,
 adminUsage: `${BASE_URL}/api/admin/usage`,
 billingMe: `${BASE_URL}/api/billing/me`,
 billingCheckout: `${BASE_URL}/api/billing/checkout`,
 billingConfirm: `${BASE_URL}/api/billing/confirm`,
 complaints: `${BASE_URL}/api/complaints`,
 favourites: `${BASE_URL}/api/favourites`,
 filterProperties: `${BASE_URL}/api/properties/filter`,
 propertyStatuses: `${BASE_URL}/api/properties/statuses`,
 placesSuggest: `${BASE_URL}/api/places/suggest`,
 placesSearchCounts: `${BASE_URL}/api/places/search-counts`,
 normalizeStatus: `${BASE_URL}/api/normalize/status`,
};

export const PROPERTY_STATUS_ENUM = [
 'AVAILABLE',
 'SOLD',
 'RENTED',
 'RESERVED',
 'WITHDRAWN',
 'ON_HOLD',
]

/** Statuses users can set from the property modal / tile controls. */
export const PROPERTY_STATUS_SELECTABLE = [
 'AVAILABLE',
 'SOLD',
 'RENTED',
 'ON_HOLD',
]

/** Search "ALL" / empty means do not filter by listing status. */
const isAllPropertyStatus = (status) => {
 const v = String(status || '').trim().toUpperCase()
 return !v || v === 'ALL' || v === 'ANY'
}

const propertyStatusPatchUrl = (propertyId) => (
 `${BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/status`
)

const propertyCommentsUrl = (propertyId) => (
 `${BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/comments`
)

const favouriteDeleteUrl = (propertyId) => (
 `${BASE_URL}/api/favourites/${encodeURIComponent(propertyId)}`
)

/** App registers this to clear auth state + force login when token is invalid/expired. */
let unauthorizedHandler = null
export const setUnauthorizedHandler = (handler) => {
 unauthorizedHandler = typeof handler === 'function' ? handler : null
}

export const isJwtExpired = (token) => {
 if (!token) return false
 try {
 const parts = String(token).split('.')
 if (parts.length < 2) return true
 const json = parts[1].replace(/-/g, '+').replace(/_/g, '/')
 const payload = JSON.parse(atob(json))
 if (!payload?.exp) return false
 return Date.now() >= Number(payload.exp) * 1000
 } catch {
 return true
 }
}

const clearLocalSession = () => {
 try {
 localStorage.removeItem('authToken')
 localStorage.removeItem('currentUser')
 } catch (_) {}
}

const notifyUnauthorized = (url = '') => {
 const path = String(url || '')
 if (
 path.includes('/api/auth/login') ||
 path.includes('/api/auth/admin/signup') ||
 path.includes('/api/auth/logout')
 ) {
 return
 }
 if (!localStorage.getItem('authToken')) return
 clearLocalSession()
 try {
 unauthorizedHandler?.()
 } catch (_) {}
}

const buildHeaders = (tokenOverride = '') => {
 const token = tokenOverride || localStorage.getItem('authToken')
 const headers = {
 'Content-Type': 'application/json',
 'bypass-tunnel-reminder': 'true',
 }

 if (token) {
 headers.Authorization = `Bearer ${token}`
 }

 return headers
}

const persistBillingOnUser = (billing) => {
 if (!billing || typeof billing !== 'object') return
 try {
 const saved = localStorage.getItem('currentUser')
 if (!saved) return
 const user = JSON.parse(saved)
 user.billing = billing
 localStorage.setItem('currentUser', JSON.stringify(user))
 window.dispatchEvent(new CustomEvent('datalou-billing', { detail: billing }))
 } catch (_) {}
}

const sendRequest = async (url, options = {}) => {
 const token = localStorage.getItem('authToken')
 if (token && isJwtExpired(token)) {
 notifyUnauthorized(url)
 const err = new Error('Session expired. Please sign in again.')
 err.status = 401
 throw err
 }

 const response = await fetch(url, {
 ...options,
 headers: {
 ...buildHeaders(),
 ...(options.headers || {}),
 },
 })

 const payload = await response.json().catch(() => null)

 if (response.status === 401) {
 notifyUnauthorized(url)
 }

 if (response.status === 402) {
 const billing = payload?.data?.billing || payload?.billing || null
 persistBillingOnUser(billing)
 }

 if (!response.ok || payload?.error) {
 const err = new Error(payload?.message || payload?.error || `Server error: ${response.status}`)
 err.status = response.status
 err.billing = payload?.data?.billing || payload?.billing || null
 throw err
 }

 return payload
}

// Payment and WhatsApp linking have their own polling, so they are never repeated here
const isRepeatable = (url, { method = 'GET' }) => method === 'GET' && !/\/api\/(billing|qr)\b/.test(url)

export const apiRequest = (url, options = {}) => (
 isRepeatable(url, options) ? withRetry(() => sendRequest(url, options)) : sendRequest(url, options)
)

export const getLoggedInUserId = () => {
 try {
 const saved = localStorage.getItem('currentUser')
 if (saved) {
 const u = JSON.parse(saved)
 return u?.id || u?._id || u?.userId || null
 }
 } catch (e) {
 console.error('Error reading currentUser from localStorage:', e)
 }
 return null
}

const QR_BOOTSTRAP_TTL_MS = 10000
const QR_READY_TTL_MS = 5 * 60 * 1000
// WhatsApp replaces its codes often, so an older one can no longer be scanned
const QR_CODE_TTL_MS = 20 * 1000
const MONITORED_BOOTSTRAP_TTL_MS = 45000
const CHATS_TAB_CACHE_TTL_MS = 10 * 60 * 1000
export const CHATS_PAGE_SIZE = 20
let qrBootstrapCache = null
let qrReadyCache = null
let monitoredBootstrapCache = null
let allChatsTabCache = null
let monitoredChatsTabCache = null
let allChatsPrefetch = null

const getChatsCacheUserKey = (userId) => String(userId || '')

const readTabCacheData = (cache, userId) => {
 if (!cache || cache.userId !== getChatsCacheUserKey(userId)) return []
 return Array.isArray(cache.data) ? cache.data : []
}

const readTabCacheMeta = (cache, userId) => {
 if (!cache || cache.userId !== getChatsCacheUserKey(userId)) {
 return { data: [], total: 0, page: 1, search: '', hasMore: true }
 }
 return {
 data: Array.isArray(cache.data) ? cache.data : [],
 total: Number(cache.total) || 0,
 page: Number(cache.page) || 1,
 search: cache.search || '',
 hasMore: cache.hasMore !== false,
 }
}

const extractScrapedChatList = (payload) => {
 if (Array.isArray(payload)) return payload
 if (Array.isArray(payload?.data)) return payload.data
 if (Array.isArray(payload?.chats)) return payload.chats
 if (Array.isArray(payload?.results)) return payload.results
 if (Array.isArray(payload?.items)) return payload.items
 if (Array.isArray(payload?.data?.chats)) return payload.data.chats
 if (Array.isArray(payload?.data?.results)) return payload.data.results
 if (Array.isArray(payload?.data?.items)) return payload.data.items
 return []
}

const normalizeScrapedChat = (chat = {}, { forceMonitored = false } = {}) => ({
 jid: chat.jid || chat.chatId || chat.id || chat._id || '',
 name: chat.name || chat.pushName || chat.displayName || chat.title || chat.jid || 'Unknown chat',
 avatar: chat.avatar || chat.profilePicUrl || chat.picture || chat.image || '',
 isMonitored: forceMonitored || Boolean(chat.is_monitored ?? chat.isMonitored ?? chat.monitored),
 createdAt: chat.created_at || chat.createdAt || chat.updated_at || chat.updatedAt || '',
})

const normalizeScrapedChatList = (payload, options = {}) => (
 extractScrapedChatList(payload)
 .map(chat => normalizeScrapedChat(chat, options))
 .filter(chat => chat.jid)
)

export const parseChatsPageResponse = (payload) => {
 const body = payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
 ? payload.data
 : payload

 const chats = normalizeScrapedChatList(body?.chats ? { data: body.chats } : payload)
 const total = Number(body?.total ?? payload?.total ?? chats.length)
 const page = Number(body?.page ?? payload?.page ?? 1)
 const pageSize = Number(body?.pageSize ?? payload?.pageSize ?? CHATS_PAGE_SIZE)
 const hasMore = typeof body?.hasMore === 'boolean'
 ? body.hasMore
 : typeof payload?.hasMore === 'boolean'
 ? payload.hasMore
 : page * pageSize < total

 return { chats, total, page, pageSize, hasMore }
}

const storeAllChatsTabCache = (userId, data, meta = {}) => {
 allChatsTabCache = {
 userId: getChatsCacheUserKey(userId),
 data: Array.isArray(data) ? data : [],
 total: Number(meta.total) || 0,
 page: Number(meta.page) || 1,
 search: meta.search || '',
 hasMore: meta.hasMore !== false,
 updatedAt: Date.now(),
 }
}

const storeMonitoredChatsTabCache = (userId, data, meta = {}) => {
 monitoredChatsTabCache = {
 userId: getChatsCacheUserKey(userId),
 data: Array.isArray(data) ? data : [],
 total: Number(meta.total) || 0,
 page: Number(meta.page) || 1,
 search: meta.search || '',
 hasMore: meta.hasMore !== false,
 updatedAt: Date.now(),
 }
}

const settleRequest = (promise) => promise.then(
 value => ({ status: 'fulfilled', value }),
 reason => ({ status: 'rejected', reason })
)

export const isWhatsAppConnected = (data) => {
 if (!data) return false
 const payload = data?.data || data
 return payload?.linked === true
 || payload?.whatsappConnected === true
 || payload?.status === 'connected'
 || payload?.status === 'authenticated'
}

/** Normalize scrape-health fields from connection-status / stats / socket payloads. */
export const extractWhatsAppHealth = (data) => {
 const p = data?.data && typeof data.data === 'object' && !Array.isArray(data.data)
  ? data.data
  : (data || {})
 const linked = p.linked === true || p.whatsappConnected === true
 const hasScrapeFields = (
  Object.prototype.hasOwnProperty.call(p, 'scrapeOk')
  || Object.prototype.hasOwnProperty.call(p, 'scraping')
  || Object.prototype.hasOwnProperty.call(p, 'needsRescan')
 )
 // Older payloads without scrape fields: treat scrape as healthy so UI stays unchanged
 const scrapeOk = hasScrapeFields
  ? (p.scrapeOk === true || p.scraping === true)
  : true
 const needsRescan = hasScrapeFields
  ? (p.needsRescan === true || (linked && !scrapeOk))
  : false

 return {
  linked,
  whatsappConnected: linked,
  scrapeOk,
  scraping: p.scraping === true,
  needsRescan: Boolean(linked && needsRescan),
  workerStatus: p.workerStatus || 'unknown',
  message: p.message || '',
  lastInboundAt: p.lastInboundAt || p.last_inbound_at || null,
  lastPostedAt: p.lastPostedAt || p.last_posted_at || null,
 }
}

/** linked but scrape dead → show banner + relink CTA (developer rule). */
export const needsWhatsAppRelink = (data) => {
 const health = extractWhatsAppHealth(data)
 return health.linked === true && health.scrapeOk === false
}

const isFreshCache = (cache, userId, ttlMs) => (
 cache
 && cache.userId === String(userId)
 && Date.now() - cache.startedAt < ttlMs
)

const getQrUrl = (endpoint, userId, cacheBust = false) => {
 const params = new URLSearchParams()
 if (userId) params.set('userId', userId)
 if (cacheBust) params.set('t', Date.now())
 const query = params.toString()
 return query ? `${endpoint}?${query}` : endpoint
}

const fetchLatestQRResponse = async (userId, token = '') => {
 const response = await fetch(getQrUrl(API_ENDPOINTS.qrLatest, userId, true), {
 headers: {
 ...buildHeaders(token),
 'Pragma': 'no-cache',
 'Cache-Control': 'no-cache, no-store, must-revalidate',
 },
 })

 const json = await response.json().catch(() => null)
 return { status: response.status, ok: response.ok, json }
}

const extractConnectionFromResult = (connectionResult) => {
 if (connectionResult?.status !== 'fulfilled') return null
 const connPayload = connectionResult.value
 return connPayload?.data || connPayload
}

const extractQrFromResult = (qrResult) => {
 if (qrResult?.status !== 'fulfilled' || !qrResult.value) return null

 const { status: resStatus, ok: resOk, json } = qrResult.value
 const rawData = Array.isArray(json?.data) ? json.data[0] : (json?.data || json)
 const qrCode = rawData?.url || rawData?.qr || json?.url || json?.qr || ''

 if (resStatus === 404 || json?.message === 'No fresh QR URL found') return null
 if (json?.data?.status === 'waiting' && !qrCode) return null
 if (!resOk || !qrCode) return null

 return {
 qrCode,
 createdAt: rawData?.created_at || rawData?.createdAt || json?.created_at || new Date().toISOString(),
 pageUrl: rawData?.page_url || rawData?.pageUrl || '',
 source: rawData?.source || 'API',
 }
}

const buildQrReadyState = (userId, connectionResult, qrResult) => {
 const connectionDetails = extractConnectionFromResult(connectionResult)
 const connected = isWhatsAppConnected(connectionDetails)
 const qrPayload = extractQrFromResult(qrResult)

 return {
 userId: String(userId),
 updatedAt: Date.now(),
 connectionDetails,
 connected,
 displayStatus: connected ? 'connected' : (qrPayload?.qrCode ? 'ready' : 'loading'),
 qrCode: qrPayload?.qrCode || null,
 qrMeta: qrPayload
 ? {
 createdAt: qrPayload.createdAt,
 pageUrl: qrPayload.pageUrl,
 source: qrPayload.source,
 }
 : null,
 }
}

/** Notify backend to release a waiting QR claim (tab close / leave Connect). */
const postQrRelease = ({ userId, keepalive = false } = {}) => {
 if (!userId) return Promise.resolve(null)

 const body = JSON.stringify({ userId })
 const headers = {
 ...buildHeaders(),
 'x-user-id': String(userId),
 }

 // Tab close: prefer sendBeacon (no custom auth headers; body carries userId)
 if (keepalive && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
  try {
   const blob = new Blob([body], { type: 'application/json' })
   const queued = navigator.sendBeacon(API_ENDPOINTS.qrRelease, blob)
   console.log('[qr] POST /api/qr/release (sendBeacon)', { userId, queued })
   return Promise.resolve(null)
  } catch (_) {
   /* fall through to fetch keepalive */
  }
 }

 return fetch(API_ENDPOINTS.qrRelease, {
  method: 'POST',
  headers,
  body,
  keepalive: !!keepalive,
 }).then(async (response) => {
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload?.error) {
   console.warn('[qr] POST /api/qr/release failed', { userId, status: response.status, payload })
   return null
  }
  console.log('[qr] POST /api/qr/release ok', { userId, keepalive: !!keepalive, payload })
  return payload
 }).catch((err) => {
  console.warn('[qr] POST /api/qr/release error', { userId, error: err?.message || err })
  return null
 })
}

export const authApi = {
 /**
  * Backend releases this user's waiting claim and tears down the QR socket.
  * On 401/403 (bad/expired token), falls back to /api/qr/release with userId.
  */
 logout: async () => {
  const token = localStorage.getItem('authToken')
  const userId = getLoggedInUserId()

  if (token) {
   try {
    const result = await apiRequest(API_ENDPOINTS.logout, { method: 'POST' })
    console.log('[auth] POST /api/auth/logout ok', { userId, result })
    return result
   } catch (err) {
    console.warn('[auth] POST /api/auth/logout failed — falling back to /api/qr/release', {
     userId,
     error: err?.message || err,
    })
   }
  } else {
   console.log('[auth] logout skipped JWT call — using /api/qr/release', { userId })
  }

  if (userId) {
   return postQrRelease({ userId, keepalive: false })
  }
  return null
 },
}

export const qrApi = {
 getLatestQR: () => {
 const userId = getLoggedInUserId()
 const url = userId ? `${API_ENDPOINTS.qrLatest}?userId=${userId}` : API_ENDPOINTS.qrLatest
 return apiRequest(url)
 },
 getConnectionStatus: () => {
 const userId = getLoggedInUserId()
 const url = userId ? `${API_ENDPOINTS.qrConnectionStatus}?userId=${userId}` : API_ENDPOINTS.qrConnectionStatus
 return apiRequest(url)
 },
 /** Open Connect: claim waiting slot so the worker starts QR immediately. */
 claimSession: async ({ userId = getLoggedInUserId() } = {}) => {
  if (!userId) return null
  try {
   const result = await apiRequest(API_ENDPOINTS.qrClaim, {
    method: 'POST',
    body: JSON.stringify({ userId }),
    headers: { 'x-user-id': String(userId) },
   })
   console.log('[qr] POST /api/qr/claim ok', { userId, result })
   return result
  } catch (err) {
   // Admins cannot claim a WhatsApp slot (backend returns 404) — ignore
   console.warn('[qr] POST /api/qr/claim failed', { userId, error: err?.message || err })
   return { failed: true, message: err?.message || '' }
  }
 },
 /** Leave Connect / close tab: release waiting claim only (linked sessions stay). */
 releaseSession: ({ userId = getLoggedInUserId(), keepalive = false } = {}) => (
  postQrRelease({ userId, keepalive })
 ),
 /** Force session back to waiting so a fresh QR can appear (relink / needsRescan). */
 resetWaiting: async ({ userId = getLoggedInUserId() } = {}) => {
  if (!userId) throw new Error('userId is required')
  const result = await apiRequest(API_ENDPOINTS.qrResetWaiting, {
   method: 'POST',
   body: JSON.stringify({ userId }),
   headers: { 'x-user-id': String(userId) },
  })
  qrReadyCache = null
  qrBootstrapCache = null
  console.log('[qr] POST /api/qr/reset-waiting ok', { userId, result })
  return result
 },
 clearQrCaches: () => {
  qrReadyCache = null
  qrBootstrapCache = null
 },
 getLatestQRResponse: ({ userId = getLoggedInUserId(), token = '' } = {}) => (
 fetchLatestQRResponse(userId, token)
 ),
 prefetchBootstrap: ({ userId = getLoggedInUserId(), token = '', force = false } = {}) => {
 if (!userId) return null

 const cacheKey = String(userId)
 const isFresh = isFreshCache(qrBootstrapCache, cacheKey, QR_BOOTSTRAP_TTL_MS)

 if (!force && isFresh) return qrBootstrapCache

 const statusUrl = getQrUrl(API_ENDPOINTS.qrConnectionStatus, userId)
 const authHeaders = token ? { Authorization: `Bearer ${token}` } : {}

 qrBootstrapCache = {
 userId: cacheKey,
 startedAt: Date.now(),
 connectionResult: settleRequest(apiRequest(statusUrl, { headers: authHeaders })),
 qrResult: settleRequest(fetchLatestQRResponse(userId, token)),
 }

 return qrBootstrapCache
 },
 consumePrefetchedBootstrap: (userId = getLoggedInUserId()) => {
 if (!userId || !qrBootstrapCache) return null
 return isFreshCache(qrBootstrapCache, userId, QR_BOOTSTRAP_TTL_MS)
 ? qrBootstrapCache
 : null
 },
 getReadyState: (userId = getLoggedInUserId()) => {
 if (!userId || !qrReadyCache) return null
 if (qrReadyCache.userId !== String(userId)) return null
 const age = Date.now() - qrReadyCache.updatedAt
 if (age > (qrReadyCache.connected ? QR_READY_TTL_MS : QR_CODE_TTL_MS)) return null
 return qrReadyCache
 },
 warmQrSession: async ({ userId = getLoggedInUserId(), token = '', force = false } = {}) => {
 if (!userId) return null

 const cacheKey = String(userId)
 if (!force && qrReadyCache?.userId === cacheKey && Date.now() - qrReadyCache.updatedAt < QR_READY_TTL_MS) {
 return qrReadyCache
 }

 const bootstrap = qrApi.prefetchBootstrap({ userId, token, force: force || !isFreshCache(qrBootstrapCache, cacheKey, QR_BOOTSTRAP_TTL_MS) })
 if (!bootstrap) return qrReadyCache

 const [connectionResult, qrResult] = await Promise.all([
 bootstrap.connectionResult,
 bootstrap.qrResult,
 ])

 qrReadyCache = buildQrReadyState(userId, connectionResult, qrResult)
 return qrReadyCache
 },
 cacheReadyFromResults: (userId, connectionResult, qrResult) => {
 if (!userId) return null
 qrReadyCache = buildQrReadyState(userId, connectionResult, qrResult)
 return qrReadyCache
 },
 getPrefetchedConnectionStatus: async (userId = getLoggedInUserId()) => {
 if (!userId) return null

 if (isFreshCache(qrBootstrapCache, userId, QR_BOOTSTRAP_TTL_MS)) {
 const connectionResult = await qrBootstrapCache.connectionResult
 if (connectionResult.status === 'fulfilled') {
 return connectionResult.value
 }
 }

 const statusUrl = getQrUrl(API_ENDPOINTS.qrConnectionStatus, userId)
 return apiRequest(statusUrl)
 },
};

export const scrapedChatsApi = {
 getChats: (options = {}) => {
 const userId = getLoggedInUserId()
 const params = new URLSearchParams()
 
 params.append('type', options.type || 'all')
 params.append('page', String(options.page ?? 1))
 params.append('pageSize', String(options.pageSize ?? CHATS_PAGE_SIZE))

 if (userId) {
 params.append('userId', userId)
 }

 const search = String(options.search || options.q || '').trim()
 if (search) {
 params.append('search', search)
 }

 Object.entries(options).forEach(([key, val]) => {
 if (!['type', 'page', 'pageSize', 'userId', 'search', 'q'].includes(key) && val !== undefined && val !== null) {
 params.append(key, val)
 }
 })

 const url = `${API_ENDPOINTS.scrapedChats}?${params.toString()}`
 return apiRequest(url)
 },
 getChatStats: () => {
 const userId = getLoggedInUserId()
 const url = userId
 ? `${API_ENDPOINTS.scrapedChatsStats}?userId=${userId}`
 : API_ENDPOINTS.scrapedChatsStats
 return apiRequest(url)
 },
 parseChatsPage: parseChatsPageResponse,
 getMessages: (chatId, opts = {}) => {
 const userId = getLoggedInUserId()
 const params = new URLSearchParams({ chatId: String(chatId || '') })
 if (userId) params.append('userId', userId)
 if (opts.limit != null) params.set('limit', String(opts.limit))
 if (opts.beforeId != null) params.set('beforeId', String(opts.beforeId))
 if (opts.q) params.set('q', String(opts.q))
 if (opts.offset != null) params.set('offset', String(opts.offset))
 if (opts.all) params.set('all', '1')
 return apiRequest(`${API_ENDPOINTS.scrapedChatMessages}?${params.toString()}`, {
  signal: opts.signal,
 })
 },
 searchMessages: (chatId, q, opts = {}) => {
 const query = String(q || '').trim()
 if (!chatId || !query) return Promise.resolve({ data: { messages: [], hasMore: false } })
 const userId = getLoggedInUserId()
 const params = new URLSearchParams({
  chatId: String(chatId),
  q: query,
  limit: String(opts.limit || 20),
 })
 if (userId) params.append('userId', userId)
 if (opts.beforeId != null) params.set('beforeId', String(opts.beforeId))
 return apiRequest(`${API_ENDPOINTS.scrapedChatMessages}?${params.toString()}`, {
  signal: opts.signal,
 })
 },
 monitorChats: (jids) => {
 const userId = getLoggedInUserId()
 return apiRequest(API_ENDPOINTS.scrapedChatsMonitor, {
 method: 'POST',
 body: JSON.stringify({
 jids: Array.isArray(jids) ? jids : [jids],
 ...(userId ? { userId } : {}),
 }),
 })
 },
 unmonitorChats: (jids) => {
 const userId = getLoggedInUserId()
 return apiRequest(API_ENDPOINTS.scrapedChatsMonitor, {
 method: 'POST',
 body: JSON.stringify({
 jids: Array.isArray(jids) ? jids : [jids],
 action: 'unmonitor',
 isMonitored: false,
 ...(userId ? { userId } : {}),
 }),
 })
 },
 getMonitoredChats: () => {
 const userId = getLoggedInUserId()
 const url = userId ? `${API_ENDPOINTS.scrapedChatsMonitored}?userId=${userId}` : API_ENDPOINTS.scrapedChatsMonitored
 return apiRequest(url)
 },
 getCachedAllChats: (userId = getLoggedInUserId()) => readTabCacheData(allChatsTabCache, userId),
 getCachedAllChatsMeta: (userId = getLoggedInUserId()) => readTabCacheMeta(allChatsTabCache, userId),
 getCachedMonitoredChats: (userId = getLoggedInUserId()) => readTabCacheData(monitoredChatsTabCache, userId),
 getCachedMonitoredChatsMeta: (userId = getLoggedInUserId()) => readTabCacheMeta(monitoredChatsTabCache, userId),
 setCachedAllChats: (data, userId = getLoggedInUserId(), meta = {}) => {
 if (!userId) return
 storeAllChatsTabCache(userId, data, meta)
 },
 setCachedMonitoredChats: (data, userId = getLoggedInUserId(), meta = {}) => {
 if (!userId) return
 storeMonitoredChatsTabCache(userId, data, meta)
 },
 prefetchAllChats: ({ userId = getLoggedInUserId(), token = '', force = false } = {}) => {
 if (!userId) return null

 const cacheKey = getChatsCacheUserKey(userId)
 if (
 !force
 && allChatsTabCache?.userId === cacheKey
 && Date.now() - allChatsTabCache.updatedAt < CHATS_TAB_CACHE_TTL_MS
 ) {
 return allChatsPrefetch
 }

 if (!force && allChatsPrefetch?.userId === cacheKey) {
 return allChatsPrefetch
 }

 const params = new URLSearchParams({
 type: 'all',
 page: '1',
 pageSize: String(CHATS_PAGE_SIZE),
 userId,
 })
 const authHeaders = token ? { Authorization: `Bearer ${token}` } : {}

 allChatsPrefetch = {
 userId: cacheKey,
 startedAt: Date.now(),
 result: settleRequest(apiRequest(`${API_ENDPOINTS.scrapedChats}?${params.toString()}`, { headers: authHeaders })),
 }

 allChatsPrefetch.result.then((settled) => {
 if (settled.status === 'fulfilled') {
 const page = parseChatsPageResponse(settled.value)
 storeAllChatsTabCache(userId, page.chats, page)
 }
 })

 return allChatsPrefetch
 },
 consumePrefetchedAllChats: async (userId = getLoggedInUserId()) => {
 const cachedMeta = readTabCacheMeta(allChatsTabCache, userId)
 if (cachedMeta.data.length > 0) return cachedMeta

 if (!allChatsPrefetch || allChatsPrefetch.userId !== getChatsCacheUserKey(userId)) {
 return null
 }

 const settled = await allChatsPrefetch.result
 if (settled.status === 'fulfilled') {
 const page = parseChatsPageResponse(settled.value)
 storeAllChatsTabCache(userId, page.chats, page)
 return readTabCacheMeta(allChatsTabCache, userId)
 }

 throw settled.reason
 },
 prefetchMonitoredChats: ({ userId = getLoggedInUserId(), token = '', force = false } = {}) => {
 if (!userId) return null

 const cacheKey = getChatsCacheUserKey(userId)
 if (
 !force
 && monitoredChatsTabCache?.userId === cacheKey
 && Date.now() - monitoredChatsTabCache.updatedAt < CHATS_TAB_CACHE_TTL_MS
 ) {
 return monitoredBootstrapCache
 }

 if (!force && isFreshCache(monitoredBootstrapCache, cacheKey, MONITORED_BOOTSTRAP_TTL_MS)) {
 return monitoredBootstrapCache
 }

 const params = new URLSearchParams({
 type: 'monitored',
 page: '1',
 pageSize: String(CHATS_PAGE_SIZE),
 userId,
 })
 const authHeaders = token ? { Authorization: `Bearer ${token}` } : {}

 monitoredBootstrapCache = {
 userId: cacheKey,
 startedAt: Date.now(),
 monitoredResult: settleRequest(
 apiRequest(`${API_ENDPOINTS.scrapedChats}?${params.toString()}`, { headers: authHeaders })
 ),
 }

 monitoredBootstrapCache.monitoredResult.then((settled) => {
 if (settled.status === 'fulfilled') {
 const page = parseChatsPageResponse(settled.value)
 storeMonitoredChatsTabCache(userId, page.chats.map(chat => ({ ...chat, isMonitored: true })), page)
 }
 })

 return monitoredBootstrapCache
 },
 consumePrefetchedMonitored: async (userId = getLoggedInUserId()) => {
 const cachedMeta = readTabCacheMeta(monitoredChatsTabCache, userId)
 if (cachedMeta.data.length > 0) return cachedMeta

 if (!userId || !monitoredBootstrapCache) return null
 if (!isFreshCache(monitoredBootstrapCache, userId, MONITORED_BOOTSTRAP_TTL_MS)) {
 monitoredBootstrapCache = null
 return null
 }

 const monitoredResult = await monitoredBootstrapCache.monitoredResult
 if (monitoredResult.status === 'fulfilled') {
 const page = parseChatsPageResponse(monitoredResult.value)
 const chats = page.chats.map(chat => ({ ...chat, isMonitored: true }))
 storeMonitoredChatsTabCache(userId, chats, page)
 return readTabCacheMeta(monitoredChatsTabCache, userId)
 }

 throw monitoredResult.reason
 },
 deleteChats: (chatIds) => {
 const userId = getLoggedInUserId()
 return apiRequest(API_ENDPOINTS.scrapedChatsDelete, {
 method: 'POST',
 body: JSON.stringify({
 chatIds: Array.isArray(chatIds) ? chatIds : [chatIds],
 ...(userId ? { userId } : {}),
 }),
 })
 },
 deleteMessages: (messageIds) => {
 const userId = getLoggedInUserId()
 return apiRequest(API_ENDPOINTS.scrapedChatsDelete, {
 method: 'POST',
 body: JSON.stringify({
 messageIds: Array.isArray(messageIds) ? messageIds : [messageIds],
 ...(userId ? { userId } : {}),
 }),
 })
 },
};

const buildPropertyFilterPayload = (filters = {}) => {
 const payload = {}

 if (!isAllPropertyStatus(filters.status)) {
 payload.status = String(filters.status).toUpperCase()
 }

 if (filters.purpose && filters.purpose !== 'All') {
 payload.purpose = filters.purpose
 }

 if (filters.city && filters.city !== 'All Cities') {
 payload.city = filters.city
 }

 const location = (filters.location || filters.query || '').trim()
 if (location) {
 payload.location = location
 }

 if (filters.propertyType && filters.propertyType !== 'All' && filters.propertyType !== 'Requirement') {
 payload.propertyType = filters.propertyType
 }
 if (filters.propertyType === 'Requirement') {
  payload.listingKind = 'REQUIREMENT'
 }
 if (filters.priceFlagged === true) payload.priceFlagged = true

 if (filters.propertySubType && filters.propertySubType !== 'Any' && filters.propertySubType !== 'Standard') {
 payload.propertySubType = filters.propertySubType
 }

 if (filters.priceMin !== '' && filters.priceMin != null) payload.priceMin = String(filters.priceMin)
 if (filters.priceMax !== '' && filters.priceMax != null) payload.priceMax = String(filters.priceMax)

 const hasAreaMin = filters.areaMin !== '' && filters.areaMin != null
 const hasAreaMax = filters.areaMax !== '' && filters.areaMax != null
 if (hasAreaMin || hasAreaMax) {
  // Always send a concrete unit so BE can convert; default Sq. Ft.
  payload.areaUnit =
   filters.areaUnit && filters.areaUnit !== 'All' ? filters.areaUnit : 'Sq. Ft.'
  if (hasAreaMin) payload.areaMin = String(filters.areaMin)
  if (hasAreaMax) payload.areaMax = String(filters.areaMax)
 }

 if (filters.sortBy) payload.sortBy = filters.sortBy

 if (filters.limit != null) payload.limit = filters.limit
 if (filters.offset != null) payload.offset = filters.offset
 if (filters.afterId) payload.afterId = filters.afterId
 if (filters.skipCount) payload.skipCount = true

 return payload
}

/** The server has no Marla unit. 1 Marla = 225 sq ft. */
const withServerArea = (filters = {}) => {
 if (filters.areaUnit !== 'Marla') return filters
 const convert = (value) => (value === '' || value == null ? value : String(Math.round(Number(value) * 225)))
 return { ...filters, areaUnit: 'Sq. Ft.', areaMin: convert(filters.areaMin), areaMax: convert(filters.areaMax) }
}

export const propertyApi = {
 getStatuses: () => apiRequest(API_ENDPOINTS.propertyStatuses),
 suggestPlaces: (q, { limit = 18, signal, filters = {} } = {}) => {
  const query = String(q || '').trim()
  if (!query) return Promise.resolve({ data: { suggestions: [] } })
  const params = new URLSearchParams({ q: query, limit: String(limit) })

  // Mirror active search filters so suggestions only show places with matching inventory
  if (filters.purpose && filters.purpose !== 'All') params.set('purpose', filters.purpose)
  if (filters.city && filters.city !== 'All Cities') params.set('city', filters.city)
  if (!isAllPropertyStatus(filters.status)) params.set('status', String(filters.status).toUpperCase())
  // Same mapping as dashboard-search — never send propertyType=Requirement
  if (filters.propertyType && filters.propertyType !== 'All' && filters.propertyType !== 'Requirement') {
    params.set('propertyType', filters.propertyType)
  }
  if (filters.propertyType === 'Requirement') params.set('listingKind', 'REQUIREMENT')
  if (filters.propertySubType && filters.propertySubType !== 'Any' && filters.propertySubType !== 'Standard') {
    params.set('propertySubType', filters.propertySubType)
  }

  return apiRequest(`${API_ENDPOINTS.placesSuggest}?${params.toString()}`, { signal })
 },
 /** COUNT-only — same totals as dashboard-search for each location label */
 searchPlaceCounts: (locations, { signal, filters = {} } = {}) => {
  const list = (Array.isArray(locations) ? locations : [])
    .map((l) => String(l || '').trim())
    .filter(Boolean)
  if (!list.length) return Promise.resolve({ data: { counts: {} } })

  const body = { locations: list }
  if (filters.purpose && filters.purpose !== 'All') body.purpose = filters.purpose
  if (filters.city && filters.city !== 'All Cities') body.city = filters.city
  if (!isAllPropertyStatus(filters.status)) body.status = String(filters.status).toUpperCase()
  if (filters.propertyType && filters.propertyType !== 'All' && filters.propertyType !== 'Requirement') {
    body.propertyType = filters.propertyType
  }
  if (filters.propertyType === 'Requirement') body.listingKind = 'REQUIREMENT'
  if (filters.propertySubType && filters.propertySubType !== 'Any' && filters.propertySubType !== 'Standard') {
    body.propertySubType = filters.propertySubType
  }

  return apiRequest(API_ENDPOINTS.placesSearchCounts, {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  })
 },
 filterProperties: (givenFilters, { signal } = {}) => {
 const filters = withServerArea(givenFilters)
 const userId = getLoggedInUserId()
 const normalizedFilters = buildPropertyFilterPayload(filters)

 // A POST, but it only reads
 return withRetry(() => sendRequest(API_ENDPOINTS.filterProperties, {
 signal,
 method: 'POST',
 body: JSON.stringify({
 filters: normalizedFilters,
 ...(userId ? { userId } : {}),
 }),
 }))
 },
 updateStatus: (propertyId, status) => {
 const normalizedId = Number(propertyId)
 if (!normalizedId || Number.isNaN(normalizedId)) {
 throw new Error('Valid propertyId is required')
 }

 const normalizedStatus = String(status || '').trim().toUpperCase()

 if (!normalizedStatus) {
 throw new Error('Property status is required')
 }

 if (!PROPERTY_STATUS_ENUM.includes(normalizedStatus)) {
 throw new Error(`Invalid status. Allowed values: ${PROPERTY_STATUS_ENUM.join(', ')}`)
 }

 return apiRequest(propertyStatusPatchUrl(normalizedId), {
 method: 'PATCH',
 body: JSON.stringify({ status: normalizedStatus }),
 })
 },
};

/**
 * Favourites — real backend APIs (JWT required).
 * POST /api/favourites toggles add/remove.
 */
export const favoritesApi = {
 list: (params = {}) => {
 const q = new URLSearchParams()
 if (params.limit != null) q.set('limit', String(params.limit))
 if (params.offset != null) q.set('offset', String(params.offset))
 const qs = q.toString()
 return apiRequest(`${API_ENDPOINTS.favourites}${qs ? `?${qs}` : ''}`)
 },
 /** Toggle favourite for a property card id (normalized_messages.id). */
 toggle: (propertyId) =>
 apiRequest(API_ENDPOINTS.favourites, {
 method: 'POST',
 body: JSON.stringify({ propertyId: Number(propertyId) }),
 }),
 remove: (propertyId) =>
 apiRequest(favouriteDeleteUrl(propertyId), { method: 'DELETE' }),
}

/** Private per-user note on a property card (one note per user/property). */
export const propertyCommentsApi = {
 list: (propertyId) => apiRequest(propertyCommentsUrl(propertyId)),
 /** Create or replace the single private note. */
 add: (propertyId, comment) =>
 apiRequest(propertyCommentsUrl(propertyId), {
 method: 'POST',
 body: JSON.stringify({ comment: String(comment || '').trim() }),
 }),
 update: (propertyId, commentId, comment) =>
 apiRequest(`${propertyCommentsUrl(propertyId)}/${encodeURIComponent(commentId)}`, {
 method: 'PATCH',
 body: JSON.stringify({ comment: String(comment || '').trim() }),
 }),
 remove: (propertyId, commentId) =>
 apiRequest(`${propertyCommentsUrl(propertyId)}/${encodeURIComponent(commentId)}`, {
 method: 'DELETE',
 }),
}

/** Status change + optional private comment note. */
export const propertyFeedbackApi = {
 submitStatusFeedback: async (propertyId, payload = {}) => {
 if (payload.status) {
 await propertyApi.updateStatus(propertyId, payload.status)
 }
 const note = String(payload.feedback || payload.comment || '').trim()
 if (note) {
 await propertyCommentsApi.add(propertyId, note)
 }
 return { data: { ok: true } }
 },
}

// ML WhatsApp AI Search — same base as backend (VITE_SCRAPPER_URL)
const ML_SEARCH_PATH = '/api/dashboard-search'
const ML_SEARCH_URL = `${BASE_URL.replace(/\/$/, '')}${ML_SEARCH_PATH}`

export const mlSearchApi = {
 dashboardSearch: (givenFilters = {}, { signal } = {}) => {
 const filters = withServerArea(givenFilters)
 const userId = getLoggedInUserId()
 const token = localStorage.getItem('authToken')
 if (token && isJwtExpired(token)) {
 notifyUnauthorized(ML_SEARCH_URL)
 return Promise.reject(Object.assign(new Error('Session expired. Please sign in again.'), { status: 401 }))
 }

 const payload = {}

 if (userId) {
 payload.userId = userId
 payload.user_id = userId
 }

 if (filters.purpose && filters.purpose !== 'All') payload.purpose = filters.purpose
 if (filters.city && filters.city !== 'All Cities') payload.city = filters.city
 if (!isAllPropertyStatus(filters.status)) payload.status = String(filters.status).toUpperCase()

 // Pass user input to ML AI 'query' field so normalization and typo-tolerance work
 const searchParam = (filters.query || filters.location || '').trim()
 if (searchParam) {
 payload.query = searchParam
 }

 if (filters.propertyType && filters.propertyType !== 'All' && filters.propertyType !== 'Requirement') payload.propertyType = filters.propertyType
 if (filters.propertySubType && filters.propertySubType !== 'Any' && filters.propertySubType !== 'Standard') {
 payload.propertySubType = filters.propertySubType
 }
 if (filters.propertyType === 'Requirement') {
  payload.listingKind = 'REQUIREMENT'
 }
 if (filters.priceFlagged === true) payload.priceFlagged = true

 if (filters.priceMin !== '' && filters.priceMin != null) payload.priceMin = parseFloat(filters.priceMin)
 if (filters.priceMax !== '' && filters.priceMax != null) payload.priceMax = parseFloat(filters.priceMax)

 const hasAreaMin = filters.areaMin !== '' && filters.areaMin != null
 const hasAreaMax = filters.areaMax !== '' && filters.areaMax != null
 if (hasAreaMin || hasAreaMax) {
  payload.areaUnit =
   filters.areaUnit && filters.areaUnit !== 'All' ? filters.areaUnit : 'Sq. Ft.'
  if (hasAreaMin) payload.areaMin = parseFloat(filters.areaMin)
  if (hasAreaMax) payload.areaMax = parseFloat(filters.areaMax)
 }
 if (filters.sortBy) payload.sortBy = filters.sortBy

 if (filters.limit != null) payload.limit = filters.limit
 else payload.limit = 80
 if (filters.offset != null) payload.offset = filters.offset
 if (filters.afterId) payload.afterId = filters.afterId
 if (filters.skipCount) payload.skipCount = true

 return withRetry(() => fetch(ML_SEARCH_URL, {
 signal,
 method: 'POST',
 headers: buildHeaders(),
 body: JSON.stringify(payload),
 }).then(async (res) => {
 const data = await res.json().catch(() => null)
 if (res.status === 401) {
 notifyUnauthorized(ML_SEARCH_URL)
 }
 if (!res.ok) {
 const err = new Error(data?.detail || data?.message || `ML API error: ${res.status}`)
 err.status = res.status
 throw err
 }
 return data
 }))
 },
};

// 🧠 AI Message Normalization API (Status Only)
export const normalizeApi = {
 getStatus: async () => {
 const userId = getLoggedInUserId()
 const queryParams = new URLSearchParams()
 if (userId) {
 queryParams.append('userId', userId)
 queryParams.append('user_id', userId)
 }

 const url = queryParams.toString()
 ? `${API_ENDPOINTS.normalizeStatus}?${queryParams.toString()}`
 : API_ENDPOINTS.normalizeStatus

 console.log('🔍 [Normalize API] Checking normalization status...', { url, userId })

 try {
 const response = await apiRequest(url)
 console.log('📊 [Normalize API] Normalization Status Response:', response)
 return response
 } catch (err) {
 console.error('❌ [Normalize API] Normalization Status Failed:', err)
 throw err
 }
 },
};

export const billingApi = {
  me: () => apiRequest(API_ENDPOINTS.billingMe),
  checkout: () => apiRequest(API_ENDPOINTS.billingCheckout, { method: 'POST' }),
  confirm: (extra = {}) => apiRequest(API_ENDPOINTS.billingConfirm, {
    method: 'POST',
    body: JSON.stringify(extra),
  }),
}

export const adminApi = {
  listUsers: () => apiRequest(API_ENDPOINTS.users),
  createUser: (user) => apiRequest(API_ENDPOINTS.users, { method: 'POST', body: JSON.stringify(user) }),
  setBilling: (id, action) => apiRequest(`${API_ENDPOINTS.users}/${encodeURIComponent(id)}/billing`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  }),
  getUser: (id, opts = {}) => {
    const params = new URLSearchParams()
    if (opts.year) params.set('year', String(opts.year))
    if (opts.month) params.set('month', String(opts.month))
    if (opts.from) params.set('from', String(opts.from))
    if (opts.to) params.set('to', String(opts.to))
    if (opts.all) params.set('all', '1')
    if (opts.msgPreset) params.set('msgPreset', String(opts.msgPreset))
    if (opts.msgFrom) params.set('msgFrom', String(opts.msgFrom))
    if (opts.msgTo) params.set('msgTo', String(opts.msgTo))
    const q = params.toString()
    return apiRequest(`${API_ENDPOINTS.users}/${encodeURIComponent(id)}${q ? `?${q}` : ''}`)
  },
  getUsage: (opts = {}) => {
    const params = new URLSearchParams()
    if (opts.year) params.set('year', String(opts.year))
    if (opts.month) params.set('month', String(opts.month))
    if (opts.from) params.set('from', String(opts.from))
    if (opts.to) params.set('to', String(opts.to))
    if (opts.all) params.set('all', '1')
    if (opts.userId != null && opts.userId !== '') params.set('userId', String(opts.userId))
    const q = params.toString()
    return apiRequest(`${API_ENDPOINTS.adminUsage}${q ? `?${q}` : ''}`)
  },
}

export const COMPLAINT_STATUSES = [
 { value: 'submitted', label: 'Submitted' },
 { value: 'read', label: 'Read' },
 { value: 'reviewing', label: 'Reviewing' },
 { value: 'in_progress', label: 'Working on it' },
 { value: 'resolved', label: 'Resolved' },
]

export const complaintsApi = {
 list: () => apiRequest(API_ENDPOINTS.complaints),
 create: ({ name, email, phone, message }) => apiRequest(API_ENDPOINTS.complaints, {
 method: 'POST',
 body: JSON.stringify({ name, email, phone, message }),
 }),
 updateStatus: (id, status) => apiRequest(`${API_ENDPOINTS.complaints}/${id}/status`, {
 method: 'PATCH',
 body: JSON.stringify({ status }),
 }),
}

// Expose on window for easy testing in browser console
if (typeof window !== 'undefined') {
 window.normalizeApi = normalizeApi
}
