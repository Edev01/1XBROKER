import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { io } from 'socket.io-client'
import { scrapedChatsApi, CHATS_PAGE_SIZE, qrApi, getLoggedInUserId, extractWhatsAppHealth, needsWhatsAppRelink } from '../../api'
import propsyncLogo from '../../assets/propsync-logo.png'

const CHAT_SYNC_INTERVALS_MS = [30000, 90000, 150000]
const CHAT_SYNC_SAME_HITS = 3
const LIVE_API = 'https://pension-claimed-combining-affiliate.trycloudflare.com'
const configuredApi = String(import.meta.env.VITE_SCRAPPER_URL || '').replace(/\/$/, '')
const SOCKET_BASE_URL = configuredApi && !configuredApi.includes('mostly-absolute-shareware-constitution')
  ? configuredApi
  : LIVE_API

const extractList = (payload) => {
 if (Array.isArray(payload)) return payload
 if (Array.isArray(payload?.data)) return payload.data
 if (Array.isArray(payload?.chats)) return payload.chats
 if (Array.isArray(payload?.results)) return payload.results
 if (Array.isArray(payload?.items)) return payload.items
 if (Array.isArray(payload?.messages)) return payload.messages
 if (Array.isArray(payload?.data?.chats)) return payload.data.chats
 if (Array.isArray(payload?.data?.results)) return payload.data.results
 if (Array.isArray(payload?.data?.items)) return payload.data.items
 if (Array.isArray(payload?.data?.messages)) return payload.data.messages
 return []
}

const normalizeDate = (value) => {
 if (!value) return ''

 const numericValue = Number(value)
 if (Number.isFinite(numericValue) && String(value).trim() !== '') {
 const date = new Date(numericValue < 1000000000000 ? numericValue * 1000 : numericValue)
 return Number.isNaN(date.getTime()) ? '' : date.toISOString()
 }

 const date = new Date(value)
 return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

const normalizeChat = (chat = {}) => ({
 jid: chat.jid || chat.chatId || chat.id || chat._id || '',
 name: chat.name || chat.pushName || chat.displayName || chat.title || chat.jid || 'Unknown chat',
 avatar: chat.avatar || chat.profilePicUrl || chat.picture || chat.image || '',
 isMonitored: Boolean(chat.is_monitored ?? chat.isMonitored ?? chat.monitored),
 createdAt: normalizeDate(chat.created_at || chat.createdAt || chat.updated_at || chat.updatedAt),
})

const getCurrentUserTokens = () => {
 const tokens = new Set()
 try {
 const saved = localStorage.getItem('currentUser')
 if (saved) {
 const user = JSON.parse(saved)
 const fullName = String(user?.fullName || user?.name || user?.username || '').toLowerCase().trim()
 const email = String(user?.email || '').toLowerCase().trim()
 const emailPrefix = email.split('@')[0]

 if (fullName) {
 tokens.add(fullName)
 fullName.split(/\s+/).forEach(part => {
 if (part.length >= 3 && part !== 'user' && part !== 'standard' && part !== 'admin') {
 tokens.add(part)
 }
 })
 }
 if (emailPrefix && emailPrefix.length >= 3) {
 tokens.add(emailPrefix)
 }
 }
 } catch {}
 return tokens
}

const normalizeMessage = (message = {}, index) => {
 const id = typeof message.id === 'object'
 ? message.id?._serialized || message.id?.id
 : message.id

 const body = message.body
 || message.text
 || message.message
 || message.content
 || message.caption
 || message._data?.body
 || ''

 const from = message.from || message.author || message.sender || message._data?.from || ''
 const to = message.to || message.recipient || message._data?.to || ''
 const senderName = message.senderName || message.sender || message.notifyName || message.pushName || message._data?.notifyName || from || 'Unknown sender'

 const explicitFromMe = message.fromMe ?? message.from_me ?? message.isFromMe ?? message.id?.fromMe ?? message.key?.fromMe

 const userTokens = getCurrentUserTokens()
 const cleanSender = String(senderName || '').toLowerCase().trim()

 let fromMe = false

 if (explicitFromMe === true || explicitFromMe === 'true') {
 fromMe = true
 } else if (typeof id === 'string' && id.startsWith('true_')) {
 fromMe = true
 } else if (cleanSender === 'you' || cleanSender === 'me' || cleanSender === 'self') {
 fromMe = true
 } else if (userTokens.size > 0 && cleanSender) {
 for (const token of userTokens) {
 if (cleanSender.includes(token) || token.includes(cleanSender)) {
 fromMe = true
 break
 }
 }
 }

 // Priority: WhatsApp `timestamp` (actual message time) → then DB `created_at`
 // `created_at` is DB insertion time which can be wrong if messages arrive out-of-order
 const msgTimestamp = normalizeDate(message.timestamp || message.t || message.created_at || message.createdAt)
 const dbCreatedAt = normalizeDate(message.created_at || message.createdAt)

 return {
 id: id || `${from || to || 'message'}-${message.timestamp || index}`,
 body: String(body || ''),
 from,
 to,
 senderName,
 type: message.type || message.messageType || message._data?.type || 'message',
 fromMe,
 createdAt: msgTimestamp || dbCreatedAt, // display timestamp
 msgTimestamp, // raw WhatsApp timestamp for sorting
 dbCreatedAt, // DB insertion time (fallback)
 }
}

const formatDateTime = (value) => {
 if (!value) return 'No timestamp'
 const date = new Date(value)
 if (Number.isNaN(date.getTime())) return 'No timestamp'

 return date.toLocaleString('en-PK', {
 day: '2-digit',
 month: 'short',
 hour: '2-digit',
 minute: '2-digit',
 })
}

const formatTimeOnly = (value) => {
 if (!value) return ''
 const date = new Date(value)
 if (Number.isNaN(date.getTime())) return ''

 return date.toLocaleString('en-PK', {
 hour: '2-digit',
 minute: '2-digit',
 })
}

const getInitial = (value) => {
 const cleaned = String(value || '').trim()
 return cleaned ? cleaned.charAt(0).toUpperCase() : '?'
}

// 🔤 Highlight matching text helper
const HighlightMatchedText = ({ text = '', query = '' }) => {
 const trimmed = query.trim()
 if (!trimmed || !text) return <span>{text}</span>

 const escapedQuery = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
 const regex = new RegExp(`(${escapedQuery})`, 'gi')
 const parts = String(text).split(regex)

 return (
 <span>
 {parts.map((part, i) =>
 regex.test(part) ? (
 <mark
 key={i}
 className="bg-emerald-200 dark:bg-emerald-500/40 text-emerald-950 dark:text-emerald-100 font-bold px-0.5 rounded transition-colors"
 >
 {part}
 </mark>
 ) : (
 <span key={i}>{part}</span>
 )
 )}
 </span>
 )
}

const ChatAvatar = ({ chat }) => {
 const [failed, setFailed] = useState(false)

 if (chat?.avatar && !failed) {
 return (
 <img
 src={chat.avatar}
 alt=""
 className="w-10 h-10 rounded-xl object-cover bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-700 shrink-0"
 onError={() => setFailed(true)}
 />
 )
 }

 return (
 <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-center text-sm font-black shrink-0">
 {getInitial(chat?.name || chat?.jid)}
 </div>
 )
}

const StatBox = ({ label, value, sub }) => (
 <div className="bg-ps-surface rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm">
 <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{label}</p>
 <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">{value}</p>
 {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</p>}
 </div>
)

const EmptyState = ({ title, description }) => (
 <div className="text-center py-12 px-4">
 <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-700/70 mx-auto mb-3 flex items-center justify-center">
 <svg className="w-6 h-6 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 4v-4z" />
 </svg>
 </div>
 <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{title}</p>
 <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{description}</p>
 </div>
)

const ConfirmModal = ({ isOpen, title, message, confirmText = 'Delete', isLoading = false, onConfirm, onCancel }) => {
 if (!isOpen) return null

 return (
 <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
 <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity" onClick={isLoading ? undefined : onCancel} />
 <div className="relative bg-ps-surface rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-md w-full p-6 space-y-4 z-10 animate-scaleUp">
 <div className="flex items-start gap-3.5">
 <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 </div>
 <div>
 <h3 className="text-base font-black text-slate-900 dark:text-slate-100">{title}</h3>
 <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{message}</p>
 </div>
 </div>

 <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700">
 <button
 type="button"
 disabled={isLoading}
 onClick={onCancel}
 className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
 >
 Cancel
 </button>
 <button
 type="button"
 disabled={isLoading}
 onClick={onConfirm}
 className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-white text-xs font-bold bg-rose-600 hover:bg-rose-500 shadow-sm hover:shadow-rose-500/20 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer"
 >
 {isLoading && (
 <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
 </svg>
 )}
 <span>{confirmText}</span>
 </button>
 </div>
 </div>
 </div>
 )
}

const ScrapedChats = ({ setToast, onGoToConnect, onBack }) => {
 const messagesEndRef = useRef(null)
 const messagesContainerRef = useRef(null)
 const dropdownRef = useRef(null)
 const chatHeaderMenuRef = useRef(null)
 const chatContextMenuRef = useRef(null)
 const chatListContainerRef = useRef(null)
 const searchInputRef = useRef(null)
 const highlightTimeoutRef = useRef(null)
 const stickToBottomRef = useRef(true)
 const loadingOlderRef = useRef(false)
 const olderSentinelRef = useRef(null)
 const messagesRef = useRef([])
 const messageSearchAbortRef = useRef(null)
 const messageSearchDebounceRef = useRef(null)
 const loadingMoreSearchRef = useRef(false)
 const searchResultsRef = useRef([])
 // Right-click context menu refs
 const chatListCtxMenuRef = useRef(null)
 const msgCtxMenuRef = useRef(null)
 const chatFilterRef = useRef('monitored')
 const allRefreshRef = useRef(null)
 const monitoredRefreshRef = useRef(null)
 const appliedSearchRef = useRef('')
 const searchDebounceRef = useRef(null)

 const initialAllMeta = scrapedChatsApi.getCachedAllChatsMeta()
 const initialMonitoredMeta = scrapedChatsApi.getCachedMonitoredChatsMeta()

 const [allChats, setAllChats] = useState(() => initialAllMeta.data.map(normalizeChat))
 const [monitoredChats, setMonitoredChats] = useState(() => (
 initialMonitoredMeta.data.map(chat => ({ ...normalizeChat(chat), isMonitored: true }))
 ))
 const [messages, setMessages] = useState([])
 messagesRef.current = messages
 const [scrapeHealthDetails, setScrapeHealthDetails] = useState(null)
 const [selectedChatId, setSelectedChatId] = useState(() => {
 if (initialMonitoredMeta.data[0]?.jid) return initialMonitoredMeta.data[0].jid
 if (initialAllMeta.data[0]?.jid) return initialAllMeta.data[0].jid
 return ''
 })
 const [selectedJids, setSelectedJids] = useState([])
 const [searchTerm, setSearchTerm] = useState('')
 const [chatFilter, setChatFilter] = useState('monitored')
 chatFilterRef.current = chatFilter
 const [filterLoading, setFilterLoading] = useState({ all: false, monitored: false })
 const [loadingChats, setLoadingChats] = useState(() => (
 initialAllMeta.data.length === 0 && initialMonitoredMeta.data.length === 0
 ))
 const [loadingMessages, setLoadingMessages] = useState(false)
 const [allChatPage, setAllChatPage] = useState(initialAllMeta.page || 1)
 const [monitoredChatPage, setMonitoredChatPage] = useState(initialMonitoredMeta.page || 1)
 const [allChatsTotal, setAllChatsTotal] = useState(initialAllMeta.total || 0)
 const [unfilteredAllChatsTotal, setUnfilteredAllChatsTotal] = useState(
 initialAllMeta.search ? 0 : (initialAllMeta.total || 0)
 )
 const unfilteredAllChatsTotalRef = useRef(unfilteredAllChatsTotal)
 unfilteredAllChatsTotalRef.current = unfilteredAllChatsTotal
 const [monitoredChatsTotal, setMonitoredChatsTotal] = useState(initialMonitoredMeta.total || 0)
 const [messagesTotal, setMessagesTotal] = useState(0)
 const [hasMoreAllChats, setHasMoreAllChats] = useState(initialAllMeta.hasMore !== false)
 const [hasMoreMonitoredChats, setHasMoreMonitoredChats] = useState(initialMonitoredMeta.hasMore !== false)
 const [loadingMoreChats, setLoadingMoreChats] = useState(false)
 const [monitoringIds, setMonitoringIds] = useState([])
 const [deletingJids, setDeletingJids] = useState([])
 const [deletingMessageIds, setDeletingMessageIds] = useState([])
 const [openDropdownJid, setOpenDropdownJid] = useState(null)
 const [dropdownPlacement, setDropdownPlacement] = useState('down')
 
 // 📱 WhatsApp Web Feature States
 const [chatHeaderMenuOpen, setChatHeaderMenuOpen] = useState(false)
 const [chatContextMenu, setChatContextMenu] = useState({
 isOpen: false,
 x: 0,
 y: 0,
 targetMessage: null,
 })
 const [isSelectionMode, setIsSelectionMode] = useState(false)
 const [selectedMessageIds, setSelectedMessageIds] = useState([])
 const [isSearchOpen, setIsSearchOpen] = useState(false)
 const [messageSearchQuery, setMessageSearchQuery] = useState('')
 const [searchResults, setSearchResults] = useState([])
 const [searchingMessages, setSearchingMessages] = useState(false)
 const [loadingMoreSearch, setLoadingMoreSearch] = useState(false)
 const [hasMoreSearch, setHasMoreSearch] = useState(false)
 const [highlightedMsgId, setHighlightedMsgId] = useState(null)
 const [hasMoreOlder, setHasMoreOlder] = useState(false)
 const [loadingOlder, setLoadingOlder] = useState(false)

 // 🖱️ Right-Click Context Menu: Chat List Item
 const [chatListContextMenu, setChatListContextMenu] = useState({
 isOpen: false, x: 0, y: 0, chat: null,
 })
 // 🖱️ Right-Click Context Menu: Message Bubble
 const [msgContextMenu, setMsgContextMenu] = useState({
 isOpen: false, x: 0, y: 0, message: null,
 })

 const [pinnedJids, setPinnedJids] = useState(() => {
 try {
 return JSON.parse(localStorage.getItem('pinned_chat_jids') || '[]')
 } catch {
 return []
 }
 })

 const [confirmModal, setConfirmModal] = useState({
 isOpen: false,
 title: '',
 message: '',
 confirmText: 'Delete',
 isLoading: false,
 onConfirm: () => {},
 })
 const [error, setError] = useState('')
 const [messageError, setMessageError] = useState('')
 const [lastSyncedAt, setLastSyncedAt] = useState('')
 const [lastSyncNote, setLastSyncNote] = useState('')
 const [showMobileMessages, setShowMobileMessages] = useState(false)
 const [simulatorOpen, setSimulatorOpen] = useState(false)
 const [simulatorMode, setSimulatorMode] = useState('web') // 'mobile' | 'web'
 const [chatDropdownPos, setChatDropdownPos] = useState(null)

 const openSimulator = (mode) => {
 setSimulatorMode(mode)
 setSimulatorOpen(true)
 setShowMobileMessages(false)
 }

 const closeSimulator = () => {
 setSimulatorOpen(false)
 setShowMobileMessages(false)
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 setSelectedJids([])
 }

 // Persist pinned chats
 useEffect(() => {
 localStorage.setItem('pinned_chat_jids', JSON.stringify(pinnedJids))
 }, [pinnedJids])

 // Close dropdowns & menus on click outside or Escape key
 useEffect(() => {
 const handleClickOutside = (e) => {
 if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 }
 if (chatHeaderMenuRef.current && !chatHeaderMenuRef.current.contains(e.target)) {
 setChatHeaderMenuOpen(false)
 }
 if (chatContextMenuRef.current && !chatContextMenuRef.current.contains(e.target)) {
 setChatContextMenu(prev => ({ ...prev, isOpen: false }))
 }
 if (chatListCtxMenuRef.current && !chatListCtxMenuRef.current.contains(e.target)) {
 setChatListContextMenu(prev => ({ ...prev, isOpen: false }))
 }
 if (msgCtxMenuRef.current && !msgCtxMenuRef.current.contains(e.target)) {
 setMsgContextMenu(prev => ({ ...prev, isOpen: false }))
 }
 }

 const handleKeyDown = (e) => {
 if (e.key === 'Escape') {
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 setChatHeaderMenuOpen(false)
 setChatContextMenu(prev => ({ ...prev, isOpen: false }))
 setChatListContextMenu(prev => ({ ...prev, isOpen: false }))
 setMsgContextMenu(prev => ({ ...prev, isOpen: false }))
 if (isSelectionMode) {
 setIsSelectionMode(false)
 setSelectedMessageIds([])
 }
 if (isSearchOpen) {
 setIsSearchOpen(false)
 setMessageSearchQuery('')
 }
 if (simulatorOpen) {
 setSimulatorOpen(false)
 setShowMobileMessages(false)
 setChatDropdownPos(null)
 setSelectedJids([])
 }
 }
 }

 document.addEventListener('mousedown', handleClickOutside)
 document.addEventListener('touchstart', handleClickOutside)
 document.addEventListener('keydown', handleKeyDown)

 return () => {
 document.removeEventListener('mousedown', handleClickOutside)
 document.removeEventListener('touchstart', handleClickOutside)
 document.removeEventListener('keydown', handleKeyDown)
 }
 }, [isSelectionMode, isSearchOpen, simulatorOpen])

 // Lock page scroll while simulator is open
 useEffect(() => {
 if (!simulatorOpen) return undefined
 const prev = document.body.style.overflow
 document.body.style.overflow = 'hidden'
 return () => {
 document.body.style.overflow = prev
 }
 }, [simulatorOpen])

 // Reveal the scroll thumb only while a list is being scrolled
 useEffect(() => {
 const containers = [chatListContainerRef.current, messagesContainerRef.current].filter(Boolean)
 if (containers.length === 0) return undefined

 const timers = new Map()

 const handleScrollActivity = (event) => {
 const el = event.currentTarget
 el.classList.add('is-scrolling')
 window.clearTimeout(timers.get(el))
 timers.set(el, window.setTimeout(() => el.classList.remove('is-scrolling'), 700))
 }

 containers.forEach(el => el.addEventListener('scroll', handleScrollActivity, { passive: true }))

 return () => {
 containers.forEach(el => {
 el.removeEventListener('scroll', handleScrollActivity)
 window.clearTimeout(timers.get(el))
 })
 }
 }, [simulatorOpen, simulatorMode, showMobileMessages])

 // Auto focus search input when search drawer opens
 useEffect(() => {
 if (isSearchOpen) {
 setTimeout(() => {
 searchInputRef.current?.focus()
 }, 100)
 }
 }, [isSearchOpen])

 // Reset chat-specific states on chat change
 const handleSelectChat = (jid) => {
 setSelectedChatId(jid)
 setShowMobileMessages(true)
 setIsSelectionMode(false)
 setSelectedMessageIds([])
 setIsSearchOpen(false)
 setMessageSearchQuery('')
 setChatHeaderMenuOpen(false)
 setChatContextMenu({ isOpen: false, x: 0, y: 0, targetMessage: null })
 }

 const mapPageChats = useCallback((chats, { forceMonitored = false } = {}) => (
 chats.map(chat => ({
 ...normalizeChat(chat),
 isMonitored: forceMonitored || Boolean(chat.isMonitored ?? chat.is_monitored),
 })).filter(chat => chat.jid)
 ), [])

 const fetchChatsPage = useCallback(async ({ type, page = 1, search = '' } = {}) => {
 const response = await scrapedChatsApi.getChats({
 type,
 page,
 pageSize: CHATS_PAGE_SIZE,
 search: search.trim() || undefined,
 })
 const pageData = scrapedChatsApi.parseChatsPage(response)
 const forceMonitored = type === 'monitored'
 return {
 chats: mapPageChats(pageData.chats, { forceMonitored }),
 total: pageData.total,
 page: pageData.page,
 hasMore: pageData.hasMore,
 }
 }, [mapPageChats])

 const mergeUniqueChats = useCallback((prevChats, nextChats) => {
 const existingJids = new Set(prevChats.map(chat => chat.jid))
 const uniqueNext = nextChats.filter(chat => !existingJids.has(chat.jid))
 return [...prevChats, ...uniqueNext]
 }, [])

 const monitoredJidSet = useMemo(
 () => new Set(monitoredChats.map(chat => chat.jid)),
 [monitoredChats]
 )

 const selectedChat = useMemo(() => {
 const fromMonitored = monitoredChats.find(chat => chat.jid === selectedChatId)
 if (fromMonitored) return fromMonitored
 const fromAll = allChats.find(chat => chat.jid === selectedChatId)
 if (!fromAll) return null
 return { ...fromAll, isMonitored: monitoredJidSet.has(fromAll.jid) }
 }, [allChats, monitoredChats, monitoredJidSet, selectedChatId])

 const monitoredCount = monitoredChats.length

 const selectedJidSet = useMemo(
 () => new Set(selectedJids),
 [selectedJids]
 )

 const selectedMsgIdSet = useMemo(
 () => new Set(selectedMessageIds),
 [selectedMessageIds]
 )

 const visibleChats = useMemo(() => {
 const baseList = chatFilter === 'monitored'
 ? monitoredChats
 : allChats.map(chat => ({
 ...chat,
 isMonitored: monitoredJidSet.has(chat.jid),
 }))

 return [...baseList].sort((a, b) => {
 const aPinned = pinnedJids.includes(a.jid)
 const bPinned = pinnedJids.includes(b.jid)
 if (aPinned && !bPinned) return -1
 if (!aPinned && bPinned) return 1
 return 0
 })
 }, [allChats, chatFilter, monitoredChats, monitoredJidSet, pinnedJids])

 const activeChatsTotal = chatFilter === 'monitored' ? monitoredChatsTotal : allChatsTotal
 const hasMoreActiveChats = chatFilter === 'monitored' ? hasMoreMonitoredChats : hasMoreAllChats

 const selectedUnmonitoredJids = useMemo(
 () => selectedJids.filter(id => allChats.some(chat => chat.jid === id) && !monitoredJidSet.has(id)),
 [allChats, monitoredJidSet, selectedJids]
 )

 const selectedMonitoredJids = useMemo(
 () => selectedJids.filter(id => monitoredJidSet.has(id)),
 [monitoredJidSet, selectedJids]
 )

 const allVisibleSelected = visibleChats.length > 0
 && visibleChats.every(chat => selectedJidSet.has(chat.jid))

 const sortMessagesAsc = useCallback((list) => (
  [...list].sort((a, b) => {
   const timeA = a.msgTimestamp ? new Date(a.msgTimestamp).getTime()
    : a.dbCreatedAt ? new Date(a.dbCreatedAt).getTime() : 0
   const timeB = b.msgTimestamp ? new Date(b.msgTimestamp).getTime()
    : b.dbCreatedAt ? new Date(b.dbCreatedAt).getTime() : 0
   if (timeA !== timeB) return timeA - timeB
   return (Number(a.id) || 0) - (Number(b.id) || 0)
  })
 ), [])

 const parseMessagesResponse = useCallback((payload) => {
  const wrapped = payload?.data && !Array.isArray(payload.data) ? payload.data : null
  const list = extractList(payload).map(normalizeMessage)
  const hasMore = payload?.hasMore === true || wrapped?.hasMore === true
  return {
   list: sortMessagesAsc(list),
   hasMore,
  }
 }, [sortMessagesAsc])

 const updateMonitorState = useCallback((jids, isMonitored) => {
 const jidSet = new Set(jids)

 if (isMonitored) {
 setMonitoredChats(prev => {
 const existing = new Map(prev.map(chat => [chat.jid, chat]))
 allChats.forEach(chat => {
 if (jidSet.has(chat.jid)) {
 existing.set(chat.jid, { ...chat, isMonitored: true })
 }
 })
 return Array.from(existing.values())
 })
 return
 }

 setMonitoredChats(prev => prev.filter(chat => !jidSet.has(chat.jid)))
 }, [allChats])

 const removeChatsByJids = useCallback((jids) => {
 const jidSet = new Set(jids)
 setAllChats(prev => {
 const next = prev.filter(chat => !jidSet.has(chat.jid))
 scrapedChatsApi.setCachedAllChats(next, undefined, {
 total: Math.max(allChatsTotal - jids.length, next.length),
 page: allChatPage,
 search: appliedSearchRef.current,
 hasMore: hasMoreAllChats,
 })
 return next
 })
 setMonitoredChats(prev => {
 const next = prev.filter(chat => !jidSet.has(chat.jid))
 scrapedChatsApi.setCachedMonitoredChats(next, undefined, {
 total: Math.max(monitoredChatsTotal - jids.length, next.length),
 page: monitoredChatPage,
 search: appliedSearchRef.current,
 hasMore: hasMoreMonitoredChats,
 })
 return next
 })
 setAllChatsTotal(prev => Math.max(prev - jids.length, 0))
 setUnfilteredAllChatsTotal(prev => Math.max(prev - jids.length, 0))
 setMonitoredChatsTotal(prev => Math.max(prev - jids.length, 0))
 }, [allChatPage, allChatsTotal, hasMoreAllChats, hasMoreMonitoredChats, monitoredChatPage, monitoredChatsTotal])

 const refreshAllChats = useCallback(async ({
 page = 1,
 search = appliedSearchRef.current,
 append = false,
 skipCache = false,
 merge = false,
 silent = false,
 keepList = false,
 } = {}) => {
 const requestedSearch = String(search || '').trim()
 if (
 allRefreshRef.current
 && page === 1
 && !append
 && (allRefreshRef.current.searchKey || '') === requestedSearch
 && (!skipCache || allRefreshRef.current.skipCache)
 ) {
 return allRefreshRef.current
 }

 const job = (async () => {
 if (page === 1 && !append && !silent) {
 setFilterLoading(prev => ({ ...prev, all: true }))
 }

 try {
 let pageResult = null

 if (!skipCache && page === 1 && !append && !requestedSearch) {
 try {
 const cached = await scrapedChatsApi.consumePrefetchedAllChats()
 if (cached?.data?.length && !String(cached.search || '').trim()) {
 pageResult = {
 chats: mapPageChats(cached.data),
 total: cached.total,
 page: cached.page,
 hasMore: cached.hasMore,
 }
 }
 } catch {
 pageResult = null
 }
 }

 if (!pageResult) {
 pageResult = await fetchChatsPage({ type: 'all', page, search: requestedSearch })
 }

 if (requestedSearch !== appliedSearchRef.current) return

 if (keepList && allChats.length > 0 && !append) {
 const hasMore = allChats.length < pageResult.total
 scrapedChatsApi.setCachedAllChats(allChats, undefined, {
 total: pageResult.total,
 page: allChatPage,
 search: requestedSearch,
 hasMore,
 })
 setAllChatsTotal(pageResult.total)
 if (!requestedSearch) {
 setUnfilteredAllChatsTotal(pageResult.total)
 }
 setHasMoreAllChats(hasMore)
 setLastSyncedAt(new Date().toISOString())
 setError('')
 return
 }

 const shouldMergeList = append || (merge && allChats.length > 0)
 const nextChats = shouldMergeList
 ? mergeUniqueChats(allChats, pageResult.chats)
 : pageResult.chats

 scrapedChatsApi.setCachedAllChats(nextChats, undefined, {
 total: pageResult.total,
 page: shouldMergeList && !append ? allChatPage : pageResult.page,
 search: requestedSearch,
 hasMore: pageResult.hasMore,
 })
 setAllChats(nextChats)
 if (!(merge && allChats.length > 0 && !append)) {
 setAllChatPage(pageResult.page)
 setHasMoreAllChats(pageResult.hasMore)
 } else {
 setHasMoreAllChats(nextChats.length < pageResult.total)
 }
 setAllChatsTotal(pageResult.total)
 if (!requestedSearch) {
 setUnfilteredAllChatsTotal(pageResult.total)
 }
 setLastSyncedAt(new Date().toISOString())
 setError('')
 } catch (err) {
 if (allChats.length === 0 && monitoredChats.length === 0) {
 setError(err.message || 'Failed to load scraped chats')
 }
 } finally {
 if (page === 1 && !append && allRefreshRef.current === job) {
 if (!silent) setFilterLoading(prev => ({ ...prev, all: false }))
 allRefreshRef.current = null
 }
 }
 })()

 if (page === 1 && !append) {
 job.searchKey = requestedSearch
 job.skipCache = skipCache
 allRefreshRef.current = job
 }
 return job
 }, [allChatPage, allChats, fetchChatsPage, mapPageChats, mergeUniqueChats, monitoredChats.length])

 const refreshMonitoredChats = useCallback(async ({
 page = 1,
 search = appliedSearchRef.current,
 append = false,
 skipCache = false,
 merge = false,
 silent = false,
 keepList = false,
 } = {}) => {
 const requestedSearch = String(search || '').trim()
 if (
 monitoredRefreshRef.current
 && page === 1
 && !append
 && (monitoredRefreshRef.current.searchKey || '') === requestedSearch
 && (!skipCache || monitoredRefreshRef.current.skipCache)
 ) {
 return monitoredRefreshRef.current
 }

 const job = (async () => {
 if (page === 1 && !append && !silent) {
 setFilterLoading(prev => ({ ...prev, monitored: true }))
 }

 try {
 let pageResult = null

 if (!skipCache && page === 1 && !append && !requestedSearch) {
 try {
 const cached = await scrapedChatsApi.consumePrefetchedMonitored()
 if (cached?.data?.length && !String(cached.search || '').trim()) {
 pageResult = {
 chats: mapPageChats(cached.data, { forceMonitored: true }),
 total: cached.total,
 page: cached.page,
 hasMore: cached.hasMore,
 }
 }
 } catch {
 pageResult = null
 }
 }

 if (!pageResult) {
 pageResult = await fetchChatsPage({ type: 'monitored', page, search: requestedSearch })
 }

 if (requestedSearch !== appliedSearchRef.current) return

 if (keepList && monitoredChats.length > 0 && !append) {
 const hasMore = monitoredChats.length < pageResult.total
 scrapedChatsApi.setCachedMonitoredChats(monitoredChats, undefined, {
 total: pageResult.total,
 page: monitoredChatPage,
 search: requestedSearch,
 hasMore,
 })
 setMonitoredChatsTotal(pageResult.total)
 setHasMoreMonitoredChats(hasMore)
 setLastSyncedAt(new Date().toISOString())
 setError('')
 return
 }

 const shouldMergeList = append || (merge && monitoredChats.length > 0)
 const nextChats = shouldMergeList
 ? mergeUniqueChats(monitoredChats, pageResult.chats)
 : pageResult.chats

 scrapedChatsApi.setCachedMonitoredChats(nextChats, undefined, {
 total: pageResult.total,
 page: shouldMergeList && !append ? monitoredChatPage : pageResult.page,
 search: requestedSearch,
 hasMore: pageResult.hasMore,
 })
 setMonitoredChats(nextChats)
 if (!(merge && monitoredChats.length > 0 && !append)) {
 setMonitoredChatPage(pageResult.page)
 setHasMoreMonitoredChats(pageResult.hasMore)
 } else {
 setHasMoreMonitoredChats(nextChats.length < pageResult.total)
 }
 setMonitoredChatsTotal(pageResult.total)
 setLastSyncedAt(new Date().toISOString())
 setError('')
 } catch (err) {
 if (allChats.length === 0 && monitoredChats.length === 0) {
 setError(err.message || 'Failed to load monitored chats')
 }
 } finally {
 if (page === 1 && !append && monitoredRefreshRef.current === job) {
 if (!silent) setFilterLoading(prev => ({ ...prev, monitored: false }))
 monitoredRefreshRef.current = null
 }
 }
 })()

 if (page === 1 && !append) {
 job.searchKey = requestedSearch
 job.skipCache = skipCache
 monitoredRefreshRef.current = job
 }
 return job
 }, [allChats.length, fetchChatsPage, mapPageChats, mergeUniqueChats, monitoredChatPage, monitoredChats])

 const refreshChats = useCallback(async ({ skipCache = true, merge = true, silent = false, keepList = false } = {}) => {
 if (!silent) {
 setLoadingChats(true)
 setError('')
 }

 try {
 await Promise.allSettled([
 refreshAllChats({
 page: 1,
 search: appliedSearchRef.current,
 append: false,
 skipCache,
 merge,
 silent,
 keepList,
 }),
 refreshMonitoredChats({
 page: 1,
 search: appliedSearchRef.current,
 append: false,
 skipCache,
 merge,
 silent,
 keepList,
 }),
 ])
 } finally {
 if (!silent) setLoadingChats(false)
 }
 }, [refreshAllChats, refreshMonitoredChats])

 const handleFilterChange = useCallback((nextFilter) => {
 if (nextFilter === chatFilterRef.current) return
 setChatFilter(nextFilter)

 if (nextFilter === 'monitored') {
 void refreshMonitoredChats({
 page: 1,
 search: appliedSearchRef.current,
 append: false,
 })
 return
 }

 void refreshAllChats({
 page: 1,
 search: appliedSearchRef.current,
 append: false,
 })
 }, [refreshAllChats, refreshMonitoredChats])

 const refreshAllChatsRef = useRef(refreshAllChats)
 const refreshMonitoredChatsRef = useRef(refreshMonitoredChats)
 const refreshChatsRef = useRef(refreshChats)
 refreshAllChatsRef.current = refreshAllChats
 refreshMonitoredChatsRef.current = refreshMonitoredChats
 refreshChatsRef.current = refreshChats

 // 📜 Infinite Scroll: append next page when user scrolls to bottom
 const loadMoreChats = useCallback(async () => {
 if (loadingMoreChats || loadingChats || !hasMoreActiveChats) return

 setLoadingMoreChats(true)

 try {
 if (chatFilter === 'monitored') {
 const nextPage = monitoredChatPage + 1
 const pageResult = await fetchChatsPage({
 type: 'monitored',
 page: nextPage,
 search: appliedSearchRef.current,
 })

 setMonitoredChats(prev => {
 const next = mergeUniqueChats(prev, pageResult.chats)
 scrapedChatsApi.setCachedMonitoredChats(next, undefined, {
 total: pageResult.total,
 page: pageResult.page,
 search: appliedSearchRef.current,
 hasMore: pageResult.hasMore,
 })
 return next
 })
 setMonitoredChatPage(pageResult.page)
 setMonitoredChatsTotal(pageResult.total)
 setHasMoreMonitoredChats(pageResult.hasMore)
 } else {
 const nextPage = allChatPage + 1
 const pageResult = await fetchChatsPage({
 type: 'all',
 page: nextPage,
 search: appliedSearchRef.current,
 })

 setAllChats(prev => {
 const next = mergeUniqueChats(prev, pageResult.chats)
 scrapedChatsApi.setCachedAllChats(next, undefined, {
 total: pageResult.total,
 page: pageResult.page,
 search: appliedSearchRef.current,
 hasMore: pageResult.hasMore,
 })
 return next
 })
 setAllChatPage(pageResult.page)
 setAllChatsTotal(pageResult.total)
 setHasMoreAllChats(pageResult.hasMore)
 }
 } catch (err) {
 console.warn('Failed to load more chats on scroll:', err.message)
 } finally {
 setLoadingMoreChats(false)
 }
 }, [
 allChatPage,
 chatFilter,
 fetchChatsPage,
 hasMoreActiveChats,
 loadingChats,
 loadingMoreChats,
 mergeUniqueChats,
 monitoredChatPage,
 ])

 // Scroll listener for chat list container
 const handleChatListScroll = useCallback((e) => {
 const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
 // When within 120px of the bottom, fetch next page of chats
 if (scrollHeight - scrollTop - clientHeight < 120) {
 loadMoreChats()
 }
 }, [loadMoreChats])

 const MSG_PAGE_SIZE = 20

 const loadMessages = useCallback(async (chatId) => {
 if (!chatId) {
  setMessages([])
  setHasMoreOlder(false)
  return
 }

 stickToBottomRef.current = true
 loadingOlderRef.current = false
 setLoadingMessages(true)
 setMessageError('')
 setHasMoreOlder(false)
 setLoadingOlder(false)

 try {
  const payload = await scrapedChatsApi.getMessages(chatId, { limit: MSG_PAGE_SIZE })
  const { list, hasMore } = parseMessagesResponse(payload)
  setMessages(list)
  setHasMoreOlder(hasMore || list.length >= MSG_PAGE_SIZE)
 } catch (err) {
  setMessages([])
  setHasMoreOlder(false)
  setMessageError(err.message || 'Failed to load messages')
 } finally {
  setLoadingMessages(false)
 }
 }, [parseMessagesResponse])

 const loadOlderMessages = useCallback(async () => {
 if (!selectedChatId || loadingOlderRef.current || loadingMessages || !hasMoreOlder) return
 const oldest = messagesRef.current[0]
 const beforeId = Number(oldest?.id)
 if (!Number.isFinite(beforeId) || beforeId <= 0) return

 loadingOlderRef.current = true
 stickToBottomRef.current = false
 setLoadingOlder(true)

 const container = messagesContainerRef.current
 const prevHeight = container?.scrollHeight || 0
 const prevTop = container?.scrollTop || 0

 try {
  const payload = await scrapedChatsApi.getMessages(selectedChatId, {
   limit: MSG_PAGE_SIZE,
   beforeId,
  })
  const { list, hasMore } = parseMessagesResponse(payload)
  const seen = new Set((messagesRef.current || []).map((m) => String(m.id)))
  const older = list.filter((m) => m.id != null && !seen.has(String(m.id)))
  if (!older.length) {
   setHasMoreOlder(false)
   return
  }

  setMessages((prev) => {
   const have = new Set(prev.map((m) => String(m.id)))
   const add = older.filter((m) => !have.has(String(m.id)))
   return add.length ? [...add, ...prev] : prev
  })
  setHasMoreOlder(hasMore || older.length >= MSG_PAGE_SIZE)

  requestAnimationFrame(() => {
   const el = messagesContainerRef.current
   if (!el) return
   const delta = el.scrollHeight - prevHeight
   el.scrollTop = prevTop + delta
  })
 } catch (err) {
  console.warn('Failed to load older messages:', err.message)
 } finally {
  loadingOlderRef.current = false
  setLoadingOlder(false)
 }
 }, [hasMoreOlder, loadingMessages, parseMessagesResponse, selectedChatId])

 const handleMessagesScroll = useCallback((e) => {
  const { scrollTop } = e.currentTarget
  if (scrollTop < 120) {
   loadOlderMessages()
  }
 }, [loadOlderMessages])

 useEffect(() => {
  const root = messagesContainerRef.current
  const target = olderSentinelRef.current
  if (!root || !target || !hasMoreOlder || loadingMessages) return undefined
  const io = new IntersectionObserver((entries) => {
   if (entries.some((entry) => entry.isIntersecting)) loadOlderMessages()
  }, { root, rootMargin: '120px 0px 0px 0px', threshold: 0 })
  io.observe(target)
  return () => io.disconnect()
 }, [hasMoreOlder, loadingMessages, loadOlderMessages, selectedChatId, messages.length])


 useEffect(() => {
 const hasCache = allChats.length > 0 || monitoredChats.length > 0
 if (!hasCache) {
 setLoadingChats(true)
 }

 let cancelled = false
 Promise.allSettled([
 refreshAllChatsRef.current({ page: 1, search: '', append: false }),
 refreshMonitoredChatsRef.current({ page: 1, search: '', append: false }),
 scrapedChatsApi.getChatStats(),
 qrApi.getConnectionStatus(),
 ]).then((results) => {
 const statsResult = results[2]
 if (statsResult?.status === 'fulfilled') {
 const stats = statsResult.value?.data || statsResult.value
 if (stats?.total != null) setUnfilteredAllChatsTotal(Number(stats.total))
 if (stats?.total != null && !appliedSearchRef.current) setAllChatsTotal(Number(stats.total))
 if (stats?.monitored != null) setMonitoredChatsTotal(Number(stats.monitored))
 if (stats?.messages != null) setMessagesTotal(Number(stats.messages))
 }
 const connResult = results[3]
 if (connResult?.status === 'fulfilled') {
 const conn = connResult.value?.data || connResult.value
 if (!cancelled) setScrapeHealthDetails(conn)
 }
 }).finally(() => {
 if (!cancelled) setLoadingChats(false)
 })

 return () => {
 cancelled = true
 }
 }, [])

 // Live scrape_health / connection status (same payload) while chats page is open
 useEffect(() => {
 const userId = getLoggedInUserId()
 if (!userId) return undefined

 let socket
 try {
  socket = io(SOCKET_BASE_URL, {
   transports: ['polling', 'websocket'],
   reconnection: true,
  })
  socket.on('connect', () => {
   socket.emit('join_user_room', { userId })
  })
  const onScrapeStatus = (data) => {
   if (data && typeof data === 'object') {
    setScrapeHealthDetails((prev) => ({ ...(prev || {}), ...data }))
   }
  }
  socket.on('whatsapp_connection_status', onScrapeStatus)
  socket.on('scrape_health', onScrapeStatus)
 } catch (err) {
  console.warn('ScrapedChats scrape-health socket failed:', err)
 }

 return () => {
  if (socket) socket.disconnect()
 }
 }, [])

 useEffect(() => {
 let cancelled = false
 let timer = null
 let intervalIndex = 0
 let sameHits = 0

 const clearTimer = () => {
 if (timer) {
 clearTimeout(timer)
 timer = null
 }
 }

 const schedule = () => {
 clearTimer()
 if (cancelled || document.hidden) return
 timer = setTimeout(runTick, CHAT_SYNC_INTERVALS_MS[intervalIndex])
 }

 const runTick = async () => {
 if (cancelled || document.hidden) return
 if (appliedSearchRef.current) {
 schedule()
 return
 }

 const beforeTotal = unfilteredAllChatsTotalRef.current
 await refreshChatsRef.current({ skipCache: true, merge: false, silent: true, keepList: true })
 if (cancelled) return

 const afterTotal = unfilteredAllChatsTotalRef.current
 if (afterTotal === beforeTotal) {
 sameHits += 1
 setLastSyncNote('same')
 if (sameHits >= CHAT_SYNC_SAME_HITS && intervalIndex < CHAT_SYNC_INTERVALS_MS.length - 1) {
 intervalIndex += 1
 sameHits = 0
 }
 } else {
 sameHits = 0
 intervalIndex = 0
 setLastSyncNote('new')
 }

 schedule()
 }

 const onVisibility = () => {
 if (document.hidden) clearTimer()
 else schedule()
 }

 document.addEventListener('visibilitychange', onVisibility)
 schedule()

 return () => {
 cancelled = true
 clearTimer()
 document.removeEventListener('visibilitychange', onVisibility)
 }
 }, [])

 useEffect(() => {
 if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)

 searchDebounceRef.current = setTimeout(() => {
 const nextSearch = searchTerm.trim()
 if (nextSearch === appliedSearchRef.current) return
 appliedSearchRef.current = nextSearch

 if (chatFilterRef.current === 'monitored') {
 void refreshMonitoredChatsRef.current({
 page: 1,
 search: nextSearch,
 append: false,
 })
 } else {
 void refreshAllChatsRef.current({
 page: 1,
 search: nextSearch,
 append: false,
 })
 }
 }, 400)

 return () => {
 if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
 }
 }, [searchTerm])

 useEffect(() => {
 loadMessages(selectedChatId)
 setMessageSearchQuery('')
 setSearchResults([])
 setHasMoreSearch(false)
 }, [loadMessages, selectedChatId])

 const scrollToBottom = useCallback((behavior = 'auto') => {
 // Primary: use messagesEndRef scrollIntoView — most reliable after DOM paint
 if (messagesEndRef.current) {
 messagesEndRef.current.scrollIntoView({ behavior, block: 'end' })
 return
 }
 // Fallback: manually set scrollTop to max
 if (messagesContainerRef.current) {
 messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
 }
 }, [])

 // Auto-scroll to latest only on initial open / refresh — not when loading older
 useEffect(() => {
 if (!loadingMessages && messages.length > 0 && !isSearchOpen && stickToBottomRef.current) {
 const frame = requestAnimationFrame(() => {
 scrollToBottom('auto')
 })
 const timer = setTimeout(() => {
 scrollToBottom('auto')
 }, 80)
 return () => {
 cancelAnimationFrame(frame)
 clearTimeout(timer)
 }
 }
 }, [messages, loadingMessages, selectedChatId, scrollToBottom, isSearchOpen])

 // 🔍 Server-side in-chat search — first 20, then scroll for more (covers all matches via pages)
 useEffect(() => {
 searchResultsRef.current = searchResults
 }, [searchResults])

 useEffect(() => {
 if (!isSearchOpen || !selectedChatId) return undefined
 const q = messageSearchQuery.trim()
 if (!q) {
  setSearchResults([])
  setHasMoreSearch(false)
  setSearchingMessages(false)
  setLoadingMoreSearch(false)
  return undefined
 }

 if (messageSearchDebounceRef.current) clearTimeout(messageSearchDebounceRef.current)
 messageSearchDebounceRef.current = setTimeout(() => {
  if (messageSearchAbortRef.current) messageSearchAbortRef.current.abort()
  const controller = new AbortController()
  messageSearchAbortRef.current = controller
  setSearchingMessages(true)
  setHasMoreSearch(false)
  setLoadingMoreSearch(false)
  loadingMoreSearchRef.current = false
  scrapedChatsApi
   .searchMessages(selectedChatId, q, { limit: 20, signal: controller.signal })
   .then((payload) => {
    if (controller.signal.aborted) return
    const raw = payload?.data && !Array.isArray(payload.data) ? payload.data : payload
    const list = extractList(payload).map(normalizeMessage)
    setSearchResults(list)
    setHasMoreSearch(Boolean(payload?.hasMore) || Boolean(raw?.hasMore) || list.length >= 20)
   })
   .catch((err) => {
    if (err?.name === 'AbortError') return
    setSearchResults([])
    setHasMoreSearch(false)
   })
   .finally(() => {
    if (!controller.signal.aborted) setSearchingMessages(false)
   })
 }, 100)

 return () => {
  if (messageSearchDebounceRef.current) clearTimeout(messageSearchDebounceRef.current)
 }
 }, [isSearchOpen, messageSearchQuery, selectedChatId])

 const loadMoreSearchResults = useCallback(async () => {
  const q = messageSearchQuery.trim()
  if (!selectedChatId || !q || !hasMoreSearch || loadingMoreSearchRef.current || searchingMessages) return
  const last = searchResultsRef.current[searchResultsRef.current.length - 1]
  const beforeId = Number(last?.id)
  if (!Number.isFinite(beforeId) || beforeId <= 0) return

  loadingMoreSearchRef.current = true
  setLoadingMoreSearch(true)
  try {
   const payload = await scrapedChatsApi.searchMessages(selectedChatId, q, {
    limit: 20,
    beforeId,
   })
   const raw = payload?.data && !Array.isArray(payload.data) ? payload.data : payload
   const list = extractList(payload).map(normalizeMessage)
   if (!list.length) {
    setHasMoreSearch(false)
    return
   }
   const seen = new Set((searchResultsRef.current || []).map((m) => String(m.id)))
   const add = list.filter((m) => m.id != null && !seen.has(String(m.id)))
   if (!add.length) {
    setHasMoreSearch(false)
    return
   }
   setSearchResults((prev) => {
    const have = new Set(prev.map((m) => String(m.id)))
    const extra = add.filter((m) => !have.has(String(m.id)))
    return extra.length ? [...prev, ...extra] : prev
   })
   setHasMoreSearch(Boolean(payload?.hasMore) || Boolean(raw?.hasMore) || add.length >= 20)
  } catch (err) {
   console.warn('Load more search failed:', err.message)
  } finally {
   loadingMoreSearchRef.current = false
   setLoadingMoreSearch(false)
  }
 }, [hasMoreSearch, messageSearchQuery, searchingMessages, selectedChatId])

 const handleSearchResultsScroll = useCallback((e) => {
  const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
  if (scrollHeight - scrollTop - clientHeight < 100) {
   loadMoreSearchResults()
  }
 }, [loadMoreSearchResults])

 // Jump to message — load a window around it if not currently in the open page
 const handleJumpToMessage = async (messageId) => {
 const id = messageId
 const ensureVisible = () => {
  const el = document.getElementById(`msg-${id}`)
  const container = messagesContainerRef.current
  if (!el || !container) return false
  const containerRect = container.getBoundingClientRect()
  const elRect = el.getBoundingClientRect()
  const targetScrollTop = container.scrollTop + (elRect.top - containerRect.top) - (container.clientHeight / 2) + (el.clientHeight / 2)
  container.scrollTo({ top: Math.max(0, targetScrollTop), behavior: 'smooth' })
  setHighlightedMsgId(id)
  if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
  highlightTimeoutRef.current = setTimeout(() => setHighlightedMsgId(null), 2500)
  return true
 }

 if (ensureVisible()) return

 if (!selectedChatId || !id) return
 stickToBottomRef.current = false
 try {
  const beforeId = Number(id) + 1
  const payload = await scrapedChatsApi.getMessages(selectedChatId, {
   limit: 20,
   beforeId: Number.isFinite(beforeId) ? beforeId : undefined,
  })
  const { list, hasMore } = parseMessagesResponse(payload)
  if (list.length) {
   setMessages(list)
   setHasMoreOlder(hasMore)
   requestAnimationFrame(() => {
    requestAnimationFrame(() => { ensureVisible() })
   })
  }
 } catch (err) {
  console.warn('Jump to message failed:', err.message)
 }
 }
 // 📱 WhatsApp Web Right-Click Context Menu on Chat Messages Area
 const handleChatAreaContextMenu = (e, message = null) => {
 if (!selectedChat) return
 e.preventDefault()
 e.stopPropagation()

 const menuWidth = 240
 const menuHeight = 300 // chat area menu: 7 items
 const spaceBelow = window.innerHeight - e.clientY
 const openUpward = spaceBelow < menuHeight + 16

 const x = Math.min(Math.max(8, e.clientX), window.innerWidth - menuWidth - 12)
 const y = openUpward
 ? Math.max(8, e.clientY - menuHeight)
 : Math.min(e.clientY, window.innerHeight - menuHeight - 12)

 setChatHeaderMenuOpen(false)
 setOpenDropdownJid(null)
 setChatContextMenu({
 isOpen: true,
 x,
 y,
 openUpward,
 targetMessage: message,
 })
 }

 // 🖱️ Right-Click on Chat List Item → show context menu (smart up/down)
 const handleChatListContextMenu = (e, chat) => {
 e.preventDefault()
 e.stopPropagation()
 const menuWidth = 220
 const menuHeight = 200 // 4 items
 const spaceBelow = window.innerHeight - e.clientY
 const openUpward = spaceBelow < menuHeight + 16

 const x = Math.min(Math.max(8, e.clientX), window.innerWidth - menuWidth - 12)
 const y = openUpward
 ? Math.max(8, e.clientY - menuHeight)
 : Math.min(e.clientY, window.innerHeight - menuHeight - 12)

 setOpenDropdownJid(null)
 setChatHeaderMenuOpen(false)
 setMsgContextMenu(prev => ({ ...prev, isOpen: false }))
 setChatListContextMenu({ isOpen: true, x, y, openUpward, chat })
 }

 // 🖱️ Right-Click on Message Bubble → show context menu (smart up/down)
 const handleMsgContextMenu = (e, message) => {
 e.preventDefault()
 e.stopPropagation()
 const menuWidth = 200
 const menuHeight = 150 // 3 items
 const spaceBelow = window.innerHeight - e.clientY
 const openUpward = spaceBelow < menuHeight + 16

 const x = Math.min(Math.max(8, e.clientX), window.innerWidth - menuWidth - 12)
 const y = openUpward
 ? Math.max(8, e.clientY - menuHeight)
 : Math.min(e.clientY, window.innerHeight - menuHeight - 12)

 setChatHeaderMenuOpen(false)
 setOpenDropdownJid(null)
 setChatListContextMenu(prev => ({ ...prev, isOpen: false }))
 setMsgContextMenu({ isOpen: true, x, y, openUpward, message })
 }


 // ✅ Toggle Single Message Selection
 const toggleSelectMessage = (messageId) => {
 setSelectedMessageIds(prev =>
 prev.includes(messageId)
 ? prev.filter(id => id !== messageId)
 : [...prev, messageId]
 )
 }

 // ✅ Toggle Select All Messages
 const toggleSelectAllMessages = () => {
 if (selectedMessageIds.length === messages.length) {
 setSelectedMessageIds([])
 } else {
 setSelectedMessageIds(messages.map(m => m.id))
 }
 }

 // ✕ Exit Selection Mode
 const handleCancelSelectionMode = () => {
 setIsSelectionMode(false)
 setSelectedMessageIds([])
 }

 // ✕ Close Active Chat (WhatsApp Style)
 const handleCloseChat = () => {
 setChatHeaderMenuOpen(false)
 setChatContextMenu({ isOpen: false, x: 0, y: 0, targetMessage: null })
 setSelectedChatId('')
 setIsSearchOpen(false)
 setMessageSearchQuery('')
 setIsSelectionMode(false)
 setSelectedMessageIds([])
 setShowMobileMessages(false)
 setToast?.({ type: 'info', message: 'Chat closed' })
 }

 const toggleChatSelection = (chat) => {
 if (!chat?.jid || monitoringIds.includes(chat.jid)) return

 setSelectedJids(prev => (
 prev.includes(chat.jid)
 ? prev.filter(id => id !== chat.jid)
 : [...prev, chat.jid]
 ))
 }

 const handleSelectChatFromDropdown = (chat) => {
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 toggleChatSelection(chat)
 }

 const clearChatListSelection = () => {
 setSelectedJids([])
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 }

 const toggleVisibleSelection = () => {
 const visibleIds = visibleChats.map(chat => chat.jid)
 if (visibleIds.length === 0) return

 setSelectedJids(prev => {
 if (visibleIds.every(id => prev.includes(id))) {
 return prev.filter(id => !visibleIds.includes(id))
 }

 return Array.from(new Set([...prev, ...visibleIds]))
 })
 }

 const handleMonitorSelected = async () => {
 if (selectedUnmonitoredJids.length === 0) return

 setMonitoringIds(prev => Array.from(new Set([...prev, ...selectedUnmonitoredJids])))

 try {
 await scrapedChatsApi.monitorChats(selectedUnmonitoredJids)
 setToast?.({ type: 'success', message: `${selectedUnmonitoredJids.length} chat${selectedUnmonitoredJids.length > 1 ? 's' : ''} added to monitored chats` })
 setSelectedJids(prev => prev.filter(id => !selectedUnmonitoredJids.includes(id)))
 void refreshMonitoredChats()
 } catch (err) {
 setToast?.({ type: 'error', message: err.message || 'Failed to monitor selected chats' })
 } finally {
 setMonitoringIds(prev => prev.filter(id => !selectedUnmonitoredJids.includes(id)))
 }
 }

 const handleUnmonitorSelected = async () => {
 if (selectedMonitoredJids.length === 0) return

 const jidsToUnmonitor = [...selectedMonitoredJids]
 setMonitoringIds(prev => Array.from(new Set([...prev, ...jidsToUnmonitor])))

 // Optimistic update
 updateMonitorState(jidsToUnmonitor, false)

 try {
 await scrapedChatsApi.unmonitorChats(jidsToUnmonitor)
 setToast?.({ type: 'success', message: `${jidsToUnmonitor.length} chat${jidsToUnmonitor.length > 1 ? 's' : ''} unmonitored successfully` })
 setSelectedJids(prev => prev.filter(id => !jidsToUnmonitor.includes(id)))
 void refreshMonitoredChats()
 } catch (err) {
 void refreshMonitoredChats()
 setToast?.({ type: 'error', message: err.message || 'Failed to unmonitor selected chats' })
 } finally {
 setMonitoringIds(prev => prev.filter(id => !jidsToUnmonitor.includes(id)))
 }
 }

 const closeConfirmModal = () => {
 setConfirmModal(prev => ({ ...prev, isOpen: false, isLoading: false }))
 }

 const promptDeleteChats = (jids, chatName = '') => {
 if (!jids || jids.length === 0) return
 const isSingle = jids.length === 1
 const title = isSingle ? `Delete "${chatName || 'Chat'}"?` : `Delete ${jids.length} Selected Chats?`
 const message = isSingle
 ? 'This chat and all of its scraped messages will be permanently deleted.'
 : `All ${jids.length} selected chats and their scraped messages will be permanently deleted.`

 setConfirmModal({
 isOpen: true,
 title,
 message,
 confirmText: isSingle ? 'Delete Chat' : `Delete ${jids.length} Chats`,
 isLoading: false,
 onConfirm: () => executeDeleteChats(jids),
 })
 }

 const executeDeleteChats = async (jids) => {
 setConfirmModal(prev => ({ ...prev, isLoading: true }))
 setDeletingJids(prev => Array.from(new Set([...prev, ...jids])))

 try {
 await scrapedChatsApi.deleteChats(jids)
 setToast?.({
 type: 'success',
 message: `${jids.length} chat${jids.length > 1 ? 's' : ''} deleted successfully`,
 })

 removeChatsByJids(jids)
 setSelectedJids(prev => prev.filter(id => !jids.includes(id)))

 if (jids.includes(selectedChatId)) {
 const remaining = visibleChats.filter(c => !jids.includes(c.jid))
 setSelectedChatId(remaining[0]?.jid || '')
 setIsSelectionMode(false)
 setSelectedMessageIds([])
 setIsSearchOpen(false)
 }

 closeConfirmModal()
 void refreshChats()
 } catch (err) {
 setToast?.({ type: 'error', message: err.message || 'Failed to delete selected chats' })
 setConfirmModal(prev => ({ ...prev, isLoading: false }))
 } finally {
 setDeletingJids(prev => prev.filter(id => !jids.includes(id)))
 }
 }

 const promptDeleteMessage = (message) => {
 if (!message?.id) return
 setConfirmModal({
 isOpen: true,
 title: 'Delete Message?',
 message: 'This scraped message will be permanently deleted.',
 confirmText: 'Delete Message',
 isLoading: false,
 onConfirm: () => executeDeleteMessages([message.id]),
 })
 }

 const promptDeleteSelectedMessages = () => {
 if (selectedMessageIds.length === 0) return
 const isSingle = selectedMessageIds.length === 1
 setConfirmModal({
 isOpen: true,
 title: isSingle ? 'Delete 1 Selected Message?' : `Delete ${selectedMessageIds.length} Selected Messages?`,
 message: `The selected ${selectedMessageIds.length} message(s) will be permanently deleted.`,
 confirmText: 'Delete Messages',
 isLoading: false,
 onConfirm: () => executeDeleteMessages(selectedMessageIds),
 })
 }

 const promptClearChat = (chat) => {
 if (!messages || messages.length === 0) {
 setToast?.({ type: 'info', message: 'No messages to clear in this chat' })
 return
 }
 const ids = messages.map(m => m.id).filter(Boolean)
 setConfirmModal({
 isOpen: true,
 title: `Clear All Messages for "${chat.name}"?`,
 message: `All ${messages.length} scraped message(s) in this chat will be permanently deleted.`,
 confirmText: 'Clear All Messages',
 isLoading: false,
 onConfirm: () => executeDeleteMessages(ids, true),
 })
 }

 const executeDeleteMessages = async (messageIds, isClearAll = false) => {
 setConfirmModal(prev => ({ ...prev, isLoading: true }))
 setDeletingMessageIds(prev => Array.from(new Set([...prev, ...messageIds])))

 try {
 await scrapedChatsApi.deleteMessages(messageIds)
 setToast?.({
 type: 'success',
 message: isClearAll
 ? 'All messages cleared successfully'
 : `${messageIds.length} message${messageIds.length > 1 ? 's' : ''} deleted successfully`,
 })

 setMessages(prev => prev.filter(m => !messageIds.includes(m.id)))
 setSelectedMessageIds([])
 setIsSelectionMode(false)
 closeConfirmModal()
 } catch (err) {
 setToast?.({ type: 'error', message: err.message || 'Failed to delete message(s)' })
 setConfirmModal(prev => ({ ...prev, isLoading: false }))
 } finally {
 setDeletingMessageIds(prev => prev.filter(id => !messageIds.includes(id)))
 }
 }

 const togglePinChat = (chat) => {
 if (!chat?.jid) return
 const isPinned = pinnedJids.includes(chat.jid)
 if (isPinned) {
 setPinnedJids(prev => prev.filter(id => id !== chat.jid))
 setToast?.({ type: 'success', message: `"${chat.name}" unpinned` })
 } else {
 setPinnedJids(prev => [chat.jid, ...prev.filter(id => id !== chat.jid)])
 setToast?.({ type: 'success', message: `"${chat.name}" pinned to top 📌` })
 }
 setOpenDropdownJid(null)
 }

 const handleToggleMonitorSingle = async (chat) => {
 setOpenDropdownJid(null)
 if (!chat?.jid) return
 const jid = chat.jid
 setMonitoringIds(prev => Array.from(new Set([...prev, jid])))

 if (chat.isMonitored) {
 updateMonitorState([jid], false)
 try {
 await scrapedChatsApi.unmonitorChats([jid])
 setToast?.({ type: 'success', message: `"${chat.name}" unmonitored` })
 void refreshMonitoredChats()
 } catch (err) {
 void refreshMonitoredChats()
 setToast?.({ type: 'error', message: err.message || 'Failed to unmonitor chat' })
 } finally {
 setMonitoringIds(prev => prev.filter(id => id !== jid))
 }
 } else {
 updateMonitorState([jid], true)
 try {
 await scrapedChatsApi.monitorChats([jid])
 setToast?.({ type: 'success', message: `"${chat.name}" added to monitored chats` })
 void refreshMonitoredChats()
 } catch (err) {
 void refreshMonitoredChats()
 setToast?.({ type: 'error', message: err.message || 'Failed to monitor chat' })
 } finally {
 setMonitoringIds(prev => prev.filter(id => id !== jid))
 }
 }
 }

 const handleClearChatFromDropdown = async (chat) => {
 setOpenDropdownJid(null)
 if (!chat?.jid) return

 if (chat.jid === selectedChatId && messages.length > 0) {
 promptClearChat(chat)
 return
 }

 try {
 const payload = await scrapedChatsApi.getMessages(chat.jid, { all: true, limit: 10000 })
 const list = extractList(payload)
 if (list.length === 0) {
 setToast?.({ type: 'info', message: 'No messages to clear in this chat' })
 return
 }
 const ids = list.map(m => (typeof m.id === 'object' ? m.id?._serialized || m.id?.id : m.id) || m._id).filter(Boolean)
 setConfirmModal({
 isOpen: true,
 title: `Clear All Messages for "${chat.name}"?`,
 message: `All ${ids.length} scraped message(s) in this chat will be permanently deleted.`,
 confirmText: 'Clear All Messages',
 isLoading: false,
 onConfirm: async () => {
 setConfirmModal(prev => ({ ...prev, isLoading: true }))
 try {
 await scrapedChatsApi.deleteMessages(ids)
 setToast?.({ type: 'success', message: `Messages cleared for "${chat.name}"` })
 if (chat.jid === selectedChatId) {
 setMessages([])
 }
 closeConfirmModal()
 } catch (e) {
 setToast?.({ type: 'error', message: e.message || 'Failed to clear messages' })
 setConfirmModal(prev => ({ ...prev, isLoading: false }))
 }
 }
 })
 } catch (err) {
 setToast?.({ type: 'error', message: err.message || 'Failed to fetch messages to clear' })
 }
 }

 const handleDeleteChatFromDropdown = (chat) => {
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 promptDeleteChats([chat.jid], chat.name)
 }

 const handleOpenDropdown = (event, chat) => {
 event.stopPropagation()
 if (openDropdownJid === chat.jid) {
 setOpenDropdownJid(null)
 setChatDropdownPos(null)
 return
 }

 const buttonRect = event.currentTarget.getBoundingClientRect()
 const containerRect = chatListContainerRef.current?.getBoundingClientRect()

 const spaceBelow = containerRect
 ? containerRect.bottom - buttonRect.bottom
 : window.innerHeight - buttonRect.bottom

 const openUpward = spaceBelow < 230
 setDropdownPlacement(openUpward ? 'up' : 'down')

 if (simulatorMode === 'mobile') {
 const menuWidth = 196
 let left = buttonRect.right - menuWidth
 left = Math.max(12, Math.min(left, window.innerWidth - menuWidth - 12))
 setChatDropdownPos({
 top: buttonRect.top,
 bottom: buttonRect.bottom,
 left,
 openUpward,
 })
 } else {
 setChatDropdownPos(null)
 }

 setOpenDropdownJid(chat.jid)
 }

 const showChatListCheckboxes = selectedJids.length > 0
 const scrapeHealth = extractWhatsAppHealth(scrapeHealthDetails)
 const showScrapeRelinkBanner = needsWhatsAppRelink(scrapeHealthDetails)

 return (
 <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 transition-colors">
 <div className="mb-5">
 <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 sm:text-2xl">Scraped Chats</h1>
 <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
 WhatsApp chats, monitored status, and scraped messages
 </p>
 </div>

 {showScrapeRelinkBanner && (
 <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30 sm:flex-row sm:items-center sm:justify-between">
 <div className="min-w-0">
 <p className="text-sm font-bold text-amber-900 dark:text-amber-200">New messages may not be saving</p>
 <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300/90">
 {scrapeHealth.message
 || 'WhatsApp is linked, but scraping is unhealthy. Relink WhatsApp to restore message capture.'}
 </p>
 </div>
 {typeof onGoToConnect === 'function' && (
 <button
 type="button"
 onClick={onGoToConnect}
 className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-500"
 >
 Relink WhatsApp
 </button>
 )}
 </div>
 )}

 <div className="grid grid-cols-2 gap-3 mb-5">
 <StatBox label="Total chats" value={unfilteredAllChatsTotal || allChatsTotal || allChats.length} sub="Paginated from scraped chats API" />
 <StatBox label="Monitored" value={monitoredChatsTotal || monitoredCount} sub="Tracked by monitor API" />
 <StatBox label="Messages" value={messagesTotal} sub="From chats stats API" />
 <StatBox
 label="Last sync"
 value={lastSyncedAt ? formatDateTime(lastSyncedAt) : 'Pending'}
 sub={
 lastSyncNote === 'same'
 ? 'Checked · no new chats'
 : lastSyncNote === 'new'
 ? 'New chats added'
 : 'Dashboard refresh time'
 }
 />
 </div>

 {error && (
 <div className="mb-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">
 {error}
 </div>
 )}

 {/* Open simulator — same data/handlers, UI shell only */}
 <div className="mb-2 flex flex-col gap-3 rounded-2xl border border-ps bg-ps-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
 <div>
 <p className="text-sm font-bold text-slate-900 dark:text-slate-100">PropSync Simulator</p>
 <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
 <span className="sm:hidden">See the chats and messages.</span>
 <span className="hidden sm:inline">See the chats and messages in mobile view or web view.</span>
 </p>
 </div>
 <div className="flex flex-wrap gap-2">
 {/* <button
 type="button"
 onClick={() => openSimulator('mobile')}
 className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500 sm:flex-none"
 >
 <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
 </svg>
 <span className="sm:hidden">Open chats</span>
 <span className="hidden sm:inline">Open Mobile</span>
 </button> */}
 <button
 type="button"
 onClick={() => openSimulator('web')}
 className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 sm:flex-none"
 >
 <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
 </svg>
 Open Web
 </button>
 </div>
 </div>

 {simulatorOpen && (
 <div
 className={`fixed inset-0 z-[60] bg-slate-900/70 ${
 simulatorMode === 'web'
 ? 'flex flex-col'
 : 'flex items-stretch justify-center p-0 sm:items-center sm:p-4'
 }`}
 role="dialog"
 aria-modal="true"
 aria-label="WhatsApp simulator"
 >
 <div
 className={
 simulatorMode === 'web'
 ? 'flex h-full min-h-0 w-full flex-col bg-ps-page'
 : 'relative mx-auto flex h-full w-full flex-col overflow-hidden bg-ps-surface shadow-[0_25px_80px_rgba(0,0,0,0.55)] sm:h-[min(860px,94dvh)] sm:w-[320px] sm:max-w-[320px] sm:rounded-[2rem] sm:border-[9px] sm:border-slate-950 sm:ring-1 sm:ring-slate-700/70'
 }
 >
 {simulatorMode === 'web' ? (
 <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ps bg-ps-surface px-4 py-2.5">
 <div className="flex min-w-0 items-center gap-2">
 <button
 type="button"
 onClick={closeSimulator}
 className="shrink-0 rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
 aria-label="Back"
 title="Back"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
 </svg>
 </button>
 {/* Close simulator only — does not use AppBar nav (logo → Scraped Chats) */}
 <button
 type="button"
 onClick={closeSimulator}
 className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
 aria-label="Close simulator"
 >
 <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1">
 <img src={propsyncLogo} alt="" className="h-full w-full object-contain" />
 </span>
 <span className="min-w-0">
 <span className="block truncate text-sm font-bold text-slate-900 dark:text-slate-100">
 {selectedJids.length > 0 ? `${selectedJids.length} selected` : 'PropSync · Web'}
 </span>
 <span className="block truncate text-[11px] text-slate-500">Scraped chats simulator</span>
 </span>
 </button>
 </div>
 <div className="flex shrink-0 items-center gap-1.5">
 {selectedUnmonitoredJids.length > 0 && (
 <button
 type="button"
 onClick={handleMonitorSelected}
 disabled={monitoringIds.length > 0}
 className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
 >
 <svg className={`h-4 w-4 ${monitoringIds.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 Monitor ({selectedUnmonitoredJids.length})
 </button>
 )}
 {selectedMonitoredJids.length > 0 && (
 <button
 type="button"
 onClick={handleUnmonitorSelected}
 disabled={monitoringIds.length > 0}
 className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-amber-500 disabled:opacity-60"
 >
 <svg className={`h-4 w-4 ${monitoringIds.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 12H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 Unmonitor ({selectedMonitoredJids.length})
 </button>
 )}
 {selectedJids.length > 0 && (
 <>
 <button
 type="button"
 onClick={() => promptDeleteChats(selectedJids)}
 disabled={deletingJids.length > 0}
 className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
 >
 <svg className={`h-4 w-4 ${deletingJids.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 Delete ({selectedJids.length})
 </button>
 <button
 type="button"
 onClick={clearChatListSelection}
 className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
 >
 Clear
 </button>
 <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
 </>
 )}
 {/* <button
 type="button"
 onClick={() => { setSimulatorMode('mobile'); setShowMobileMessages(false) }}
 className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
 >
 Mobile
 </button> */}
 <button
 type="button"
 onClick={closeSimulator}
 className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-700"
 aria-label="Close simulator"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
 </button>
 </div>
 </div>
 ) : (
 <>
 {/* Phone status / notification bar — only for the desktop phone frame */}
 <div className="relative z-20 hidden shrink-0 items-center justify-between bg-ps-surface px-4 pb-1 pt-2.5 text-slate-900 sm:flex sm:rounded-t-[1.2rem]">
 <span className="text-[11px] font-semibold tracking-wide tabular-nums">
 {new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
 </span>
 <div className="pointer-events-none absolute left-1/2 top-1.5 h-[18px] w-[72px] -translate-x-1/2 rounded-full bg-slate-950" aria-hidden="true" />
 <div className="flex items-center gap-1.5 text-slate-800">
 <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 16h2v4H2v-4zm4-3h2v7H6v-7zm4-3h2v10h-2V10zm4-3h2v13h-2V7zm4-3h2v16h-2V4z" /></svg>
 <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C7.5 3 3.7 5.1 1.5 8.3l1.7 1.3C5 7.1 8.2 5.5 12 5.5s7 1.6 8.8 4.1l1.7-1.3C20.3 5.1 16.5 3 12 3zm0 5c-2.8 0-5.2 1.1-6.9 2.9l1.7 1.3C8.1 10.8 9.9 10 12 10s3.9.8 5.2 2.2l1.7-1.3C17.2 9.1 14.8 8 12 8zm0 5c-1.3 0-2.4.5-3.3 1.3L12 18l3.3-3.7c-.9-.8-2-1.3-3.3-1.3z" /></svg>
 <div className="flex items-center gap-0.5">
 <div className="relative h-2.5 w-5 rounded-[3px] border border-slate-800 p-px">
 <div className="h-full w-[70%] rounded-[1px] bg-slate-800" />
 </div>
 <div className="h-1.5 w-0.5 rounded-r-sm bg-slate-800" />
 </div>
 </div>
 </div>

 {/* PropSync app header (list only) — same placement as WhatsApp mobile title */}
 {!showMobileMessages && (
 <div className="flex shrink-0 items-center justify-between bg-ps-surface px-3.5 pb-2.5 pt-[max(0.85rem,env(safe-area-inset-top))] sm:pb-2 sm:pt-1">
 <div className="flex min-w-0 items-center gap-2">
 <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-sky-600 p-0.5">
 <img src={propsyncLogo} alt="" className="h-full w-full object-contain" />
 </div>
 {selectedJids.length > 0 ? (
 <div className="min-w-0">
 <span className="text-[17px] font-bold tracking-tight text-emerald-600">{selectedJids.length} selected</span>
 </div>
 ) : (
 <span className="truncate text-[20px] font-bold tracking-tight text-emerald-600">PropSync</span>
 )}
 </div>
 <div className="flex items-center gap-0.5 text-slate-700">
 {selectedJids.length > 0 ? (
 <>
 {selectedUnmonitoredJids.length > 0 && (
 <button
 type="button"
 title={`Monitor ${selectedUnmonitoredJids.length} selected`}
 onClick={handleMonitorSelected}
 disabled={monitoringIds.length > 0}
 className="rounded-full p-1.5 text-emerald-600 transition-colors hover:bg-emerald-50 disabled:opacity-50"
 >
 <svg className={`h-5 w-5 ${monitoringIds.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 </button>
 )}
 {selectedMonitoredJids.length > 0 && (
 <button
 type="button"
 title={`Unmonitor ${selectedMonitoredJids.length} selected`}
 onClick={handleUnmonitorSelected}
 disabled={monitoringIds.length > 0}
 className="rounded-full p-1.5 text-amber-600 transition-colors hover:bg-amber-50 disabled:opacity-50"
 >
 <svg className={`h-5 w-5 ${monitoringIds.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 12H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 </button>
 )}
 <button
 type="button"
 title={`Delete ${selectedJids.length} selected`}
 onClick={() => promptDeleteChats(selectedJids)}
 disabled={deletingJids.length > 0}
 className="rounded-full p-1.5 text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
 >
 <svg className={`h-5 w-5 ${deletingJids.length > 0 ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 </button>
 <button
 type="button"
 title="Clear selection"
 onClick={clearChatListSelection}
 className="rounded-full p-1.5 text-slate-500 transition-colors hover:bg-slate-100"
 aria-label="Clear selection"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
 </button>
 </>
 ) : (
 <>
 <button
 type="button"
 title="Refresh chats"
 aria-label="Refresh chats"
 onClick={refreshChats}
 disabled={loadingChats}
 className={`rounded-full border p-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
 loadingChats
 ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
 : 'border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-slate-100 active:scale-[0.96] active:bg-slate-200'
 }`}
 >
 <svg className={`h-5 w-5 ${loadingChats ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
 </svg>
 </button>
 <span className="rounded-full p-1.5" aria-hidden="true">
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
 </span>
 <span className="rounded-full p-1.5" aria-hidden="true">
 <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
 </span>
 </>
 )}
 </div>
 </div>
 )}
 </>
 )}

 <div className={`min-h-0 flex-1 bg-ps-surface ${
 simulatorMode === 'web'
 ? 'grid grid-cols-1 md:grid-cols-[380px_minmax(0,1fr)]'
 : 'flex flex-col'
 }`}>
 {/* Left Side: Chats List */}
 <section className={`min-h-0 flex-1 flex-col overflow-hidden bg-ps-surface ${
 simulatorMode === 'web' ? 'border-r border-ps' : ''
 } ${
 simulatorMode === 'web'
 ? (showMobileMessages ? 'hidden md:flex' : 'flex')
 : (showMobileMessages ? 'hidden' : 'flex')
 }`}>

 <div className={`border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3 ${
 simulatorMode === 'mobile' ? 'hidden' : 'p-4'
 }`}>
 <div>
 <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">Chats</h2>
 <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
 {visibleChats.length} loaded
 {activeChatsTotal > 0 ? ` of ${activeChatsTotal}` : ''}
 {' · '}
 {selectedJids.length} selected
 </p>
 </div>
 {simulatorMode === 'web' && (
 <div className="flex items-center gap-2">
 <button
 type="button"
 title="Refresh chats"
 aria-label="Refresh chats"
 onClick={refreshChats}
 disabled={loadingChats}
 className={`rounded-xl border p-2 transition-colors cursor-pointer disabled:opacity-60 ${
 loadingChats
 ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
 : 'border-slate-200 bg-ps-input/40 text-slate-700 hover:border-emerald-300 active:scale-[0.96] dark:border-slate-700 dark:text-slate-300 dark:hover:border-emerald-700'
 }`}
 >
 <svg className={`h-4 w-4 ${loadingChats ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
 </svg>
 </button>
 <div className="bg-slate-100 bg-ps-input/70 rounded-xl p-1 flex">
 {[
 { id: 'all', label: 'All' },
 { id: 'monitored', label: 'Monitored' },
 ].map(item => (
 <button
 key={item.id}
 type="button"
 onClick={() => handleFilterChange(item.id)}
 className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${chatFilter === item.id
 ? 'bg-ps-input text-emerald-700 dark:text-emerald-300 shadow-sm'
 : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
 }`}
 >
 {item.label}
 {filterLoading[item.id] && (
 <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse align-middle" />
 )}
 </button>
 ))}
 </div>
 </div>
 )}
 </div>

 {/* Search Bar inside Chats section */}
 <div className={`px-3 py-2 border-b border-slate-100 dark:border-slate-700 bg-ps-surface ${
 simulatorMode === 'mobile' ? 'pt-1' : 'px-4 py-2.5'
 }`}>
 <div className="relative w-full">
 <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
 <svg className="w-4 h-4 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 </span>
 <input
 type="text"
 value={searchTerm}
 onChange={event => setSearchTerm(event.target.value)}
 placeholder="Search chats (server)..."
 className={`w-full pl-9 pr-4 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent ${
 simulatorMode === 'mobile'
 ? 'rounded-full border-0 bg-slate-100 py-2.5'
 : 'rounded-xl border border-slate-200 dark:border-slate-700 bg-ps-page/60 py-2'
 }`}
 />
 </div>
 </div>

 <div className={`border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3 bg-ps-page/35 ${
 simulatorMode === 'mobile' ? 'px-3 py-2' : 'px-4 py-3'
 }`}>
 <button
 type="button"
 onClick={toggleVisibleSelection}
 disabled={visibleChats.length === 0}
 className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
 >
 <span className={`w-4 h-4 rounded border flex items-center justify-center ${allVisibleSelected
 ? 'bg-emerald-600 border-emerald-600 text-white'
 : 'border-slate-300 dark:border-slate-600 bg-ps-surface'
 }`}>
 {allVisibleSelected && (
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
 </svg>
 )}
 </span>
 {allVisibleSelected ? 'Unselect visible' : 'Select visible'}
 </button>
 <p className="text-[11px] text-slate-400 dark:text-slate-500">
 {visibleChats.length} loaded{activeChatsTotal > 0 ? ` of ${activeChatsTotal}` : ''} chats
 </p>
 </div>

 <div ref={chatListContainerRef} onScroll={handleChatListScroll} className="flex-1 overflow-y-auto ps-scroll-fade">
 {loadingChats && allChats.length === 0 && monitoredChats.length === 0 ? (
 <div className="p-4 space-y-3 animate-pulse">
 {[1, 2, 3].map(item => (
 <div key={item} className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-700" />
 <div className="flex-1 space-y-2">
 <div className="h-3.5 bg-slate-200 dark:bg-slate-700 rounded w-36" />
 <div className="h-2.5 bg-slate-100 dark:bg-slate-700/70 rounded w-48" />
 </div>
 </div>
 ))}
 </div>
 ) : visibleChats.length === 0 ? (
 <EmptyState
 title="No chats found"
 description={chatFilter === 'monitored' ? 'No monitored chats yet' : 'Try another search'}
 />
 ) : (
 <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
 {visibleChats.map(chat => {
 const isSelected = chat.jid === selectedChatId
 const isChecked = selectedJidSet.has(chat.jid)
 const isMonitoring = monitoringIds.includes(chat.jid)
 const isPinned = pinnedJids.includes(chat.jid)
 const isDropdownOpen = openDropdownJid === chat.jid

 return (
 <div
 key={chat.jid}
 role="button"
 tabIndex={0}
 onClick={() => handleSelectChat(chat.jid)}
 onContextMenu={(e) => handleChatListContextMenu(e, chat)}
 onKeyDown={(event) => {
 if (event.key === 'Enter' || event.key === ' ') {
 event.preventDefault()
 handleSelectChat(chat.jid)
 }
 }}
 className={`w-full text-left p-3.5 transition-all relative group cursor-pointer ${isSelected
 ? 'bg-emerald-50/80 dark:bg-emerald-950/30'
 : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'
 } ${isDropdownOpen ? 'z-30' : 'z-0'}`}
 >
 <div className="flex items-start gap-3">
 {showChatListCheckboxes && (
 <button
 type="button"
 disabled={isMonitoring}
 onClick={(event) => {
 event.stopPropagation()
 toggleChatSelection(chat)
 }}
 className={`mt-2 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${isChecked
 ? chat.isMonitored
 ? 'bg-rose-600 border-rose-600 text-white'
 : 'bg-emerald-600 border-emerald-600 text-white'
 : 'bg-ps-input border-slate-300 dark:border-slate-600 hover:border-emerald-500'
 }`}
 aria-label={`Select ${chat.name}`}
 >
 {isChecked && (
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
 </svg>
 )}
 </button>
 )}
 <ChatAvatar chat={chat} />
 <div className="flex-1 min-w-0">
 {/* Top row: Name + Time */}
 <div className="flex items-start justify-between gap-2">
 <div className="min-w-0 flex items-center gap-1.5 flex-1">
 <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{chat.name}</p>
 </div>
 <div className="flex items-center gap-1 shrink-0">
 {isPinned && (
 <span title="Pinned chat" className="text-slate-400 dark:text-slate-400">
 <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" fill="currentColor">
 <path d="M16 3H8C7.45 3 7 3.45 7 4V5.5C7 6.05 7.45 6.5 8 6.5H9V11.5L7.29 13.21C7.11 13.39 7 13.65 7 13.91V15.5C7 16.05 7.45 16.5 8 16.5H11V21C11 21.55 11.45 22 12 22C12.55 22 13 21.55 13 21V16.5H16C16.55 16.5 17 16.05 17 15.5V13.91C17 13.65 16.89 13.39 16.71 13.21L15 11.5V6.5H16C16.55 6.5 17 6.05 17 5.5V4C17 3.45 16.55 3 16 3Z" />
 </svg>
 </span>
 )}
 <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
 {formatDateTime(chat.createdAt)}
 </p>
 </div>
 </div>

 {/* Bottom row: Status / JID + Dropdown Trigger Button */}
 <div className="mt-1.5 flex items-center justify-between gap-2">
 <div className="flex items-center gap-1.5 min-w-0">
 <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${chat.isMonitored
 ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50'
 : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
 }`}>
 {chat.isMonitored ? '● Monitored' : 'New'}
 </span>
 <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate">{chat.jid}</p>
 </div>

 {/* WhatsApp Web Context Dropdown Button */}
 <div className="relative shrink-0">
 <button
 type="button"
 title="Chat options"
 onClick={(event) => handleOpenDropdown(event, chat)}
 className={`p-1.5 rounded-full transition-all cursor-pointer ${
 isDropdownOpen
 ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 opacity-100'
 : 'text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/80 opacity-70 group-hover:opacity-100'
 }`}
 >
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
 </svg>
 </button>

 {/* WhatsApp Web Style Dropdown Menu (Smart Up/Down Positioning) */}
 {isDropdownOpen && (
 <div
 ref={dropdownRef}
 onClick={(event) => event.stopPropagation()}
 style={
 simulatorMode === 'mobile' && chatDropdownPos
 ? {
 position: 'fixed',
 top: chatDropdownPos.openUpward ? undefined : chatDropdownPos.bottom + 4,
 bottom: chatDropdownPos.openUpward ? window.innerHeight - chatDropdownPos.top + 4 : undefined,
 left: chatDropdownPos.left,
 zIndex: 70,
 }
 : undefined
 }
 className={`${
 simulatorMode === 'mobile' && chatDropdownPos
 ? ''
 : `absolute right-0 ${dropdownPlacement === 'up' ? 'bottom-8 origin-bottom-right' : 'top-8 origin-top-right'}`
 } z-50 min-w-[196px] max-w-[calc(100vw-24px)] bg-ps-surface border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl py-1.5 animate-fadeIn backdrop-blur-md`}
 >
 {/* Select chat */}
 <button
 type="button"
 onClick={() => handleSelectChatFromDropdown(chat)}
 disabled={isMonitoring}
 className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left disabled:opacity-50"
 >
 <svg className={`w-4 h-4 shrink-0 ${isChecked ? 'text-emerald-600' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>{isChecked ? 'Deselect chat' : 'Select chat'}</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 1. Pin Chat / Unpin Chat */}
 <button
 type="button"
 onClick={() => togglePinChat(chat)}
 className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 {isPinned ? (
 <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current text-slate-400 dark:text-slate-300" fill="currentColor">
 <path d="M2.71 3.29a1 1 0 0 0 0 1.41l2.43 2.43C5.05 7.37 5 7.68 5 8v1.5a1 1 0 0 0 1 1h.5v2.24l-1.71 1.71A1 1 0 0 0 4.5 15.15V16.5a1 1 0 0 0 1 1H11V21a1 1 0 0 0 2 0v-3.5h3.15l3.14 3.14a1 1 0 0 0 1.41-1.41L4.12 3.29a1 1 0 0 0-1.41 0ZM14 11.5V6.5h1.5a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8.5a1 1 0 0 0-.6.2l6.1 6.1Z" />
 </svg>
 ) : (
 <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current text-slate-400 dark:text-slate-300" fill="currentColor">
 <path d="M16 3H8C7.45 3 7 3.45 7 4V5.5C7 6.05 7.45 6.5 8 6.5H9V11.5L7.29 13.21C7.11 13.39 7 13.65 7 13.91V15.5C7 16.05 7.45 16.5 8 16.5H11V21C11 21.55 11.45 22 12 22C12.55 22 13 21.55 13 21V16.5H16C16.55 16.5 17 16.05 17 15.5V13.91C17 13.65 16.89 13.39 16.71 13.21L15 11.5V6.5H16C16.55 6.5 17 6.05 17 5.5V4C17 3.45 16.55 3 16 3Z" />
 </svg>
 )}
 <span>{isPinned ? 'Unpin chat' : 'Pin chat'}</span>
 </button>

 {/* 2. Monitor / Unmonitor */}
 <button
 type="button"
 onClick={() => handleToggleMonitorSingle(chat)}
 className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className={`w-4 h-4 shrink-0 ${chat.isMonitored ? 'text-amber-500' : 'text-emerald-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>{chat.isMonitored ? 'Unmonitor' : 'Monitor'}</span>
 </button>

 {/* 3. Clear Chat */}
 <button
 type="button"
 onClick={() => handleClearChatFromDropdown(chat)}
 className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Clear chat</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 4. Delete Chat */}
 <button
 type="button"
 onClick={() => handleDeleteChatFromDropdown(chat)}
 className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete chat</span>
 </button>
 </div>
 )}
 </div>
 </div>
 </div>
 </div>
 </div>
 )
 })}

 {/* Bottom loader when fetching more chats on scroll */}
 {loadingMoreChats && (
 <div className="p-3.5 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/60 /60 border-t border-slate-100 dark:border-slate-700/60">
 <div className="w-3.5 h-3.5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
 <span className="font-semibold text-[11px]">Loading next {CHATS_PAGE_SIZE} chats...</span>
 </div>
 )}

 {!hasMoreActiveChats && visibleChats.length > 0 && (
 <div className="py-3 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-700/40">
 {activeChatsTotal > 0
 ? `All ${activeChatsTotal} matching chats loaded`
 : `All ${visibleChats.length} chats loaded`}
 </div>
 )}
 </div>
 )}
 </div>
 </section>

 {/* Right Side: Active Chat Messages with WhatsApp Web Header 3-Dots, Selection Mode & Search Drawer */}
 <section className={`relative min-h-0 flex-1 flex-col overflow-hidden bg-ps-surface ${
 simulatorMode === 'web'
 ? (showMobileMessages ? 'flex' : 'hidden md:flex')
 : (showMobileMessages ? 'flex' : 'hidden')
 }`}>
 {/* Active Chat Header */}
 <div className={`p-3.5 sm:p-4 border-b flex flex-row items-center justify-between gap-3 z-10 ${
 simulatorMode === 'mobile'
 ? 'border-emerald-700 bg-emerald-600 text-white pt-[max(0.95rem,env(safe-area-inset-top))] sm:pt-4'
 : 'border-slate-100 dark:border-slate-700 bg-ps-surface'
 }`}>
 <div className="flex items-center gap-3 min-w-0">
 <button
 type="button"
 onClick={() => {
  setShowMobileMessages(false)
  if (simulatorMode === 'web') setSelectedChatId('')
 }}
 className={`p-1.5 -ml-1 rounded-xl transition-colors shrink-0 ${
 simulatorMode === 'mobile'
 ? 'text-white/95 hover:bg-white/10'
 : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
 }`}
 aria-label="Back to chats"
 >
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
 </svg>
 </button>
 {selectedChat && <ChatAvatar chat={selectedChat} />}
 <div className="min-w-0">
 <h2 className={`text-sm font-black truncate ${
 simulatorMode === 'mobile' ? 'text-white' : 'text-slate-900 dark:text-slate-100'
 }`}>
 {selectedChat ? selectedChat.name : 'Messages'}
 </h2>
 <p className={`text-[11px] font-mono truncate mt-0.5 ${
 simulatorMode === 'mobile' ? 'text-white/75' : 'text-slate-400 dark:text-slate-500'
 }`}>
 {selectedChat ? selectedChat.jid : 'Select a chat to view conversation'}
 </p>
 </div>
 </div>

 {selectedChat && (
 <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
 {/* 🔍 Quick Search Button */}
 <button
 type="button"
 title="Search messages in chat"
 onClick={() => {
 setIsSearchOpen(prev => !prev)
 setChatHeaderMenuOpen(false)
 }}
 className={`p-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
 simulatorMode === 'mobile'
 ? (isSearchOpen
 ? 'bg-white/20 border-white/40 text-white'
 : 'border-white/25 text-white hover:bg-white/10')
 : (isSearchOpen
 ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-600 dark:text-emerald-400'
 : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700')
 }`}
 >
 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 </button>

 {/* 🔄 Reload Messages Button */}
 <button
 type="button"
 title="Reload Messages"
 onClick={() => loadMessages(selectedChat.jid)}
 disabled={loadingMessages}
 className={`p-2 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
 simulatorMode === 'mobile'
 ? 'border-white/25 bg-white/10 text-white hover:bg-white/15'
 : 'border-slate-200 dark:border-slate-700 bg-ps-input/40 text-slate-700 dark:text-slate-300 hover:border-emerald-300 dark:hover:border-emerald-700'
 }`}
 >
 <svg className={`w-4 h-4 ${loadingMessages ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
 </svg>
 </button>

 {/* 📱 3-DOTS HEADER MENU (Exact WhatsApp Web Style) */}
 <div className="relative" ref={chatHeaderMenuRef}>
 <button
 type="button"
 title="Menu"
 onClick={() => setChatHeaderMenuOpen(prev => !prev)}
 className={`p-2 rounded-xl border transition-all cursor-pointer ${
 simulatorMode === 'mobile'
 ? (chatHeaderMenuOpen
 ? 'bg-white/25 border-white/40 text-white'
 : 'border-white/25 text-white hover:bg-white/10')
 : (chatHeaderMenuOpen
 ? 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 shadow-xs'
 : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700')
 }`}
 >
 {/* WhatsApp 3 Vertical Dots Icon */}
 <svg viewBox="0 0 24 24" className={`w-4 h-4 fill-current ${
 simulatorMode === 'mobile' ? 'text-white' : 'text-slate-600 dark:text-slate-300'
 }`} fill="currentColor">
 <path d="M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
 </svg>
 </button>

 {/* 3-DOTS DROPDOWN MENU */}
 {chatHeaderMenuOpen && (
 <div className="absolute right-0 top-11 z-50 min-w-[220px] bg-ps-surface bg-ps-surface border border-slate-200 dark:border-slate-700/90 rounded-2xl shadow-2xl py-2 animate-scaleUp origin-top-right backdrop-blur-md">
 {/* 1. Search with icon */}
 <button
 type="button"
 onClick={() => {
 setChatHeaderMenuOpen(false)
 setIsSearchOpen(true)
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 <span>Search</span>
 </button>

 {/* 2. Select messages with icon */}
 <button
 type="button"
 onClick={() => {
 setChatHeaderMenuOpen(false)
 setIsSelectionMode(true)
 setSelectedMessageIds([])
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>Select messages</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 3. Pin / Unpin chat */}
 <button
 type="button"
 onClick={() => { setChatHeaderMenuOpen(false); togglePinChat(selectedChat) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current text-slate-400 dark:text-slate-300" fill="currentColor">
 <path d="M16 3H8C7.45 3 7 3.45 7 4V5.5C7 6.05 7.45 6.5 8 6.5H9V11.5L7.29 13.21C7.11 13.39 7 13.65 7 13.91V15.5C7 16.05 7.45 16.5 8 16.5H11V21C11 21.55 11.45 22 12 22C12.55 22 13 21.55 13 21V16.5H16C16.55 16.5 17 16.05 17 15.5V13.91C17 13.65 16.89 13.39 16.71 13.21L15 11.5V6.5H16C16.55 6.5 17 6.05 17 5.5V4C17 3.45 16.55 3 16 3Z" />
 </svg>
 <span>{pinnedJids.includes(selectedChat?.jid) ? 'Unpin chat' : 'Pin chat'}</span>
 </button>

 {/* 4. Monitor / Unmonitor */}
 <button
 type="button"
 onClick={() => { setChatHeaderMenuOpen(false); handleToggleMonitorSingle(selectedChat) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className={`w-4 h-4 shrink-0 ${selectedChat?.isMonitored ? 'text-amber-500' : 'text-emerald-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>{selectedChat?.isMonitored ? 'Unmonitor chat' : 'Monitor chat'}</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 5. Close chat with icon */}
 <button
 type="button"
 onClick={handleCloseChat}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 <span>Close chat</span>
 </button>

 {/* 6. Clear chat with icon */}
 <button
 type="button"
 onClick={() => {
 setChatHeaderMenuOpen(false)
 promptClearChat(selectedChat)
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Clear chat</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 7. Delete chat with icon */}
 <button
 type="button"
 onClick={() => {
 setChatHeaderMenuOpen(false)
 promptDeleteChats([selectedChat.jid], selectedChat.name)
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete chat</span>
 </button>
 </div>
 )}
 </div>
 </div>
 )}
 </div>

 {/* Messages & Search Drawer Container */}
 <div className="flex flex-1 min-h-0 overflow-hidden relative">
 {/* Conversation Messages Area */}
 <div className="flex-1 flex flex-col min-w-0 h-full relative">
 <div
 ref={messagesContainerRef}
 onScroll={handleMessagesScroll}
 onContextMenu={(e) => handleChatAreaContextMenu(e, null)}
 className="flex-1 bg-ps-page/45 p-4 overflow-y-auto ps-scroll-fade"
 >
 {!selectedChat ? (
 <EmptyState title="Select a chat" description="Messages will appear here" />
 ) : loadingMessages ? (
 <div className="space-y-3 animate-pulse">
 {[1, 2, 3, 4].map(item => (
 <div key={item} className={`flex ${item % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
 <div className="w-72 max-w-[80%] rounded-2xl bg-ps-surface border border-slate-200 dark:border-slate-700 p-4 space-y-2">
 <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-24" />
 <div className="h-3 bg-slate-100 dark:bg-slate-700/70 rounded w-full" />
 <div className="h-3 bg-slate-100 dark:bg-slate-700/70 rounded w-2/3" />
 </div>
 </div>
 ))}
 </div>
 ) : messageError ? (
 <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">
 {messageError}
 </div>
 ) : messages.length === 0 ? (
 <EmptyState title="No messages yet" description="This chat returned an empty message list" />
 ) : (
 <div className="space-y-3">
 <div ref={olderSentinelRef} className="h-px w-full" />
 {(loadingOlder || hasMoreOlder) && (
 <div className="flex justify-center py-1">
 {loadingOlder ? (
 <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
 ) : (
 <button
 type="button"
 onClick={() => loadOlderMessages()}
 className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 cursor-pointer"
 >
 Load older messages
 </button>
 )}
 </div>
 )}
 {messages.map(message => {
 const isMsgSelected = selectedMsgIdSet.has(message.id)
 const isHighlighted = highlightedMsgId === message.id

 return (
 <div
 key={message.id}
 id={`msg-${message.id}`}
 onClick={() => {
 if (isSelectionMode) {
 toggleSelectMessage(message.id)
 }
 }}
 className={`flex items-start gap-3 transition-all rounded-2xl p-1.5 ${
 message.fromMe ? 'justify-end' : 'justify-start'
 } ${
 isSelectionMode ? 'cursor-pointer hover:bg-slate-200/50 dark:hover:bg-slate-800/60' : ''
 } ${
 isMsgSelected ? 'bg-emerald-50/70 dark:bg-emerald-950/30 ring-2 ring-emerald-500/50' : ''
 } ${
 isHighlighted ? 'whatsapp-highlight' : ''
 } group`}
 >
 {/* 🔘 Selection Checkbox in Select Mode (WhatsApp Web style) */}
 {isSelectionMode && (
 <button
 type="button"
 onClick={(e) => {
 e.stopPropagation()
 toggleSelectMessage(message.id)
 }}
 className={`mt-2 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
 isMsgSelected
 ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
 : 'bg-ps-input border-slate-300 dark:border-slate-600 hover:border-emerald-500'
 }`}
 aria-label={`Select message ${message.id}`}
 >
 {isMsgSelected && (
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
 </svg>
 )}
 </button>
 )}

 <div
 onContextMenu={(e) => handleMsgContextMenu(e, message)}
 className={`relative max-w-[86%] rounded-2xl border p-3 shadow-sm transition-all ${
 message.fromMe
 ? 'bg-emerald-600 border-emerald-600 text-white'
 : 'bg-ps-surface border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
 } ${isHighlighted ? 'ring-2 ring-emerald-400 dark:ring-emerald-400' : ''}`}>
 <div className="flex items-center justify-between gap-4 mb-1.5">
 <p className={`text-[10px] font-bold truncate ${message.fromMe ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'}`}>
 {message.fromMe ? 'You' : message.senderName}
 </p>
 <div className="flex items-center gap-1.5">
 <p className={`text-[10px] shrink-0 tabular-nums ${message.fromMe ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'}`} title="Scraped message ID">
 ID {message.id}
 </p>
 <p className={`text-[10px] shrink-0 ${message.fromMe ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'}`}>
 {formatDateTime(message.createdAt)}
 </p>
 {!isSelectionMode && (
 <button
 type="button"
 title="Delete message"
 onClick={(e) => {
 e.stopPropagation()
 promptDeleteMessage(message)
 }}
 className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
 message.fromMe ? 'text-emerald-200 hover:text-white' : 'text-slate-400 hover:text-rose-500'
 }`}
 >
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 </button>
 )}
 </div>
 </div>
 <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
 {message.body || `[${message.type}]`}
 </p>
 {!message.fromMe && message.from && (
 <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-2 truncate">{message.from}</p>
 )}
 </div>
 </div>
 )
 })}
 <div ref={messagesEndRef} />
 </div>
 )}
 </div>

 {/* 📱 WHATSAPP WEB SELECTION ACTION BAR (Bottom Bar) */}
 {isSelectionMode && selectedChat && (
 <div className="p-3 bg-ps-surface bg-ps-surface border-t border-slate-200 dark:border-slate-700/80 shadow-lg flex items-center justify-between gap-3 animate-fadeIn z-20">
 {/* Left: Cancel X + Selection Count */}
 <div className="flex items-center gap-3">
 <button
 type="button"
 title="Cancel selection"
 onClick={handleCancelSelectionMode}
 className="p-2 rounded-full text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
 >
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 </button>
 <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
 {selectedMessageIds.length} selected
 </span>
 </div>

 {/* Right: Actions (Select all / Delete selected) */}
 <div className="flex items-center gap-2">
 <button
 type="button"
 onClick={toggleSelectAllMessages}
 className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
 >
 {selectedMessageIds.length === messages.length ? 'Deselect All' : 'Select All'}
 </button>

 <button
 type="button"
 title="Delete selected messages"
 onClick={promptDeleteSelectedMessages}
 disabled={selectedMessageIds.length === 0}
 className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-sm hover:shadow-rose-600/20"
 >
 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete ({selectedMessageIds.length})</span>
 </button>
 </div>
 </div>
 )}
 </div>

 {/* 🔍 WHATSAPP WEB SEARCH MESSAGES SIDE DRAWER */}
 {isSearchOpen && selectedChat && (
 <div className={`flex h-full flex-col animate-fadeIn bg-ps-page bg-ps-surface ${
 simulatorMode === 'mobile'
 ? 'z-30 w-full shrink-0 sm:absolute sm:inset-0 sm:z-40'
 : 'z-30 w-full shrink-0 border-l border-slate-200 shadow-xl dark:border-slate-700 sm:w-80 md:w-96'
 }`}>
 {/* Search Drawer Header */}
 <div className="p-4 border-b border-slate-100 dark:border-slate-700/80 flex items-center justify-between gap-3 bg-ps-surface bg-ps-page">
 <div className="flex items-center gap-3">
 <button
 type="button"
 title="Close search"
 onClick={() => {
 setIsSearchOpen(false)
 setMessageSearchQuery('')
 setSearchResults([])
 setHasMoreSearch(false)
 }}
 className="p-1.5 rounded-full text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
 >
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 </button>
 <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">Search messages</h3>
 </div>
 </div>

 {/* Search Input Bar */}
 <div className="p-3 border-b border-slate-100 dark:border-slate-700/80 bg-ps-page/50">
 <div className="relative w-full">
 <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 </span>
 <input
 ref={searchInputRef}
 type="text"
 value={messageSearchQuery}
 onChange={(e) => setMessageSearchQuery(e.target.value)}
 placeholder="Search messages"
 className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-ps-surface text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent transition-all"
 />
 <button
 type="button"
 title="Clear"
 onClick={() => {
 setMessageSearchQuery('')
 setSearchResults([])
 setHasMoreSearch(false)
 searchInputRef.current?.focus()
 }}
 className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
 >
 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 </button>
 </div>
 </div>

 {/* Search Results List */}
 <div
 className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
 onScroll={handleSearchResultsScroll}
 >
 {!messageSearchQuery.trim() ? (
 <div className="text-center py-16 px-4">
 <div className="w-12 h-12 rounded-2xl bg-slate-100 /80 mx-auto mb-3 flex items-center justify-center text-slate-400 dark:text-slate-500">
 <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 </div>
 <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Search messages</p>
 <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Search for messages within this chat</p>
 </div>
 ) : searchingMessages && searchResults.length === 0 ? (
 <div className="flex justify-center py-16">
 <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
 </div>
 ) : searchResults.length === 0 ? (
 <div className="text-center py-16 px-4 animate-fadeIn">
 <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 mx-auto mb-3 flex items-center justify-center text-rose-500">
 <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 </div>
 <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No message found</p>
 <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 truncate max-w-[200px] mx-auto">
 No messages match &ldquo;{messageSearchQuery}&rdquo;
 </p>
 </div>
 ) : (
 <div>
 {searchResults.map((msg) => (
 <div
 key={msg.id}
 role="button"
 tabIndex={0}
 onClick={() => handleJumpToMessage(msg.id)}
 onKeyDown={(e) => {
 if (e.key === 'Enter' || e.key === ' ') {
 e.preventDefault()
 handleJumpToMessage(msg.id)
 }
 }}
 className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer text-left group"
 >
 <div className="flex items-center justify-between gap-2 mb-1">
 <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
 {msg.fromMe ? 'You' : msg.senderName}
 </span>
 <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium tabular-nums">
 ID {msg.id} · {formatTimeOnly(msg.createdAt) || formatDateTime(msg.createdAt)}
 </span>
 </div>
 <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 leading-relaxed">
 <HighlightMatchedText text={msg.body} query={messageSearchQuery} />
 </p>
 </div>
 ))}
 {(loadingMoreSearch || hasMoreSearch) && (
 <div className="flex justify-center py-3">
 {loadingMoreSearch ? (
 <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
 ) : (
 <span className="h-1 w-1" aria-hidden />
 )}
 </div>
 )}
 </div>
 )}
 </div>
 </div>
 )}
 </div>
 </section>
 </div>

 {simulatorMode === 'mobile' && !showMobileMessages && (
 <nav className="shrink-0 border-t border-slate-200 bg-ps-surface px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 sm:rounded-b-[1.2rem]">
 <div className="grid grid-cols-3 gap-0.5 sm:grid-cols-4">
 <button
 type="button"
 onClick={() => handleFilterChange('all')}
 className={`flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
 chatFilter === 'all' ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-700'
 }`}
 >
 <span className={`flex h-8 w-12 items-center justify-center rounded-full ${
 chatFilter === 'all' ? 'bg-emerald-100' : ''
 }`}>
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={chatFilter === 'all' ? 2.4 : 1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
 </svg>
 </span>
 <span className="text-[10px] font-bold">All</span>
 {filterLoading.all && <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />}
 </button>
 <button
 type="button"
 onClick={() => handleFilterChange('monitored')}
 className={`flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
 chatFilter === 'monitored' ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-700'
 }`}
 >
 <span className={`flex h-8 w-12 items-center justify-center rounded-full ${
 chatFilter === 'monitored' ? 'bg-emerald-100' : ''
 }`}>
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={chatFilter === 'monitored' ? 2.4 : 1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
 </svg>
 </span>
 <span className="text-[10px] font-bold">Monitored</span>
 {filterLoading.monitored && <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />}
 </button>
 <button
 type="button"
 onClick={() => { setSimulatorMode('web'); setShowMobileMessages(false) }}
 className="hidden flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-slate-500 transition-colors hover:text-slate-700 sm:flex"
 >
 <span className="flex h-8 w-12 items-center justify-center rounded-full">
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
 </svg>
 </span>
 <span className="text-[10px] font-bold">Web</span>
 </button>
 <button
 type="button"
 onClick={closeSimulator}
 className="flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-slate-500 transition-colors hover:text-rose-600"
 aria-label="Close simulator"
 >
 <span className="flex h-8 w-12 items-center justify-center rounded-full">
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 </span>
 <span className="text-[10px] font-bold">Close</span>
 </button>
 </div>
 <div className="mx-auto mt-1 mb-0.5 hidden h-1 w-24 rounded-full bg-slate-300/90 sm:block sm:mb-1" aria-hidden="true" />
 </nav>
 )}

 {simulatorMode === 'mobile' && showMobileMessages && (
 <div className="hidden shrink-0 bg-ps-surface pb-2 pt-1 sm:block sm:rounded-b-[1.15rem]">
 <div className="mx-auto h-1 w-28 rounded-full bg-slate-300/90" aria-hidden="true" />
 </div>
 )}
 </div>
 </div>
 )}

 <ConfirmModal
 isOpen={confirmModal.isOpen}
 title={confirmModal.title}
 message={confirmModal.message}
 confirmText={confirmModal.confirmText}
 isLoading={confirmModal.isLoading}
 onConfirm={confirmModal.onConfirm}
 onCancel={closeConfirmModal}
 />

 {/* 🖱️ RIGHT-CLICK CONTEXT MENU: Chat Room Background (same as 3-dot header menu) */}
 {chatContextMenu.isOpen && selectedChat && (
 <div
 ref={chatContextMenuRef}
 style={{ position: 'fixed', top: chatContextMenu.y, left: chatContextMenu.x, zIndex: 9999 }}
 className={`min-w-[230px] bg-ps-surface bg-ps-surface border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl py-1.5 animate-scaleUp backdrop-blur-md ${
 chatContextMenu.openUpward ? 'origin-bottom-left' : 'origin-top-left'
 }`}
 >
 {/* 1. Search */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); setIsSearchOpen(true) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
 </svg>
 <span>Search</span>
 </button>

 {/* 2. Select messages */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); setIsSelectionMode(true); setSelectedMessageIds([]) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>Select messages</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 3. Pin / Unpin */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); togglePinChat(selectedChat) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current text-slate-400 dark:text-slate-300" fill="currentColor">
 <path d="M16 3H8C7.45 3 7 3.45 7 4V5.5C7 6.05 7.45 6.5 8 6.5H9V11.5L7.29 13.21C7.11 13.39 7 13.65 7 13.91V15.5C7 16.05 7.45 16.5 8 16.5H11V21C11 21.55 11.45 22 12 22C12.55 22 13 21.55 13 21V16.5H16C16.55 16.5 17 16.05 17 15.5V13.91C17 13.65 16.89 13.39 16.71 13.21L15 11.5V6.5H16C16.55 6.5 17 6.05 17 5.5V4C17 3.45 16.55 3 16 3Z" />
 </svg>
 <span>{pinnedJids.includes(selectedChat.jid) ? 'Unpin chat' : 'Pin chat'}</span>
 </button>

 {/* 4. Monitor / Unmonitor */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); handleToggleMonitorSingle(selectedChat) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className={`w-4 h-4 shrink-0 ${selectedChat.isMonitored ? 'text-amber-500' : 'text-emerald-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>{selectedChat.isMonitored ? 'Unmonitor chat' : 'Monitor chat'}</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 5. Close chat */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); handleCloseChat() }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
 </svg>
 <span>Close chat</span>
 </button>

 {/* 6. Clear chat */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); promptClearChat(selectedChat) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Clear chat</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

 {/* 7. Delete chat */}
 <button
 type="button"
 onClick={() => { setChatContextMenu(p => ({ ...p, isOpen: false })); promptDeleteChats([selectedChat.jid], selectedChat.name) }}
 className="w-full px-4 py-2.5 flex items-center gap-3.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete chat</span>
 </button>
 </div>
 )}

 {/* 🖱️ RIGHT-CLICK CONTEXT MENU: Chat List Item (WhatsApp Web Style) */}

 {chatListContextMenu.isOpen && chatListContextMenu.chat && (() => {
 const c = chatListContextMenu.chat
 const isPinnedCtx = pinnedJids.includes(c.jid)
 return (
 <div
 ref={chatListCtxMenuRef}
 style={{ position: 'fixed', top: chatListContextMenu.y, left: chatListContextMenu.x, zIndex: 9999 }}
 className={`min-w-[210px] bg-ps-surface bg-ps-surface border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl py-1.5 animate-scaleUp backdrop-blur-md ${
 chatListContextMenu.openUpward ? 'origin-bottom-left' : 'origin-top-left'
 }`}
 >
 {/* Pin / Unpin */}
 <button
 type="button"
 onClick={() => { setChatListContextMenu(p => ({ ...p, isOpen: false })); togglePinChat(c) }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current text-slate-400" fill="currentColor">
 <path d="M16 3H8C7.45 3 7 3.45 7 4V5.5C7 6.05 7.45 6.5 8 6.5H9V11.5L7.29 13.21C7.11 13.39 7 13.65 7 13.91V15.5C7 16.05 7.45 16.5 8 16.5H11V21C11 21.55 11.45 22 12 22C12.55 22 13 21.55 13 21V16.5H16C16.55 16.5 17 16.05 17 15.5V13.91C17 13.65 16.89 13.39 16.71 13.21L15 11.5V6.5H16C16.55 6.5 17 6.05 17 5.5V4C17 3.45 16.55 3 16 3Z" />
 </svg>
 <span>{isPinnedCtx ? 'Unpin chat' : 'Pin chat'}</span>
 </button>

 {/* Monitor / Unmonitor */}
 <button
 type="button"
 onClick={() => { setChatListContextMenu(p => ({ ...p, isOpen: false })); handleToggleMonitorSingle(c) }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className={`w-4 h-4 shrink-0 ${c.isMonitored ? 'text-amber-500' : 'text-emerald-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>{c.isMonitored ? 'Unmonitor' : 'Monitor'}</span>
 </button>

 {/* Clear chat */}
 <button
 type="button"
 onClick={() => { setChatListContextMenu(p => ({ ...p, isOpen: false })); handleClearChatFromDropdown(c) }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Clear chat</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/60" />

 {/* Delete chat */}
 <button
 type="button"
 onClick={() => { setChatListContextMenu(p => ({ ...p, isOpen: false })); handleDeleteChatFromDropdown(c) }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete chat</span>
 </button>
 </div>
 )
 })()}

 {/* 🖱️ RIGHT-CLICK CONTEXT MENU: Message Bubble (WhatsApp Web Style) */}
 {msgContextMenu.isOpen && msgContextMenu.message && (
 <div
 ref={msgCtxMenuRef}
 style={{ position: 'fixed', top: msgContextMenu.y, left: msgContextMenu.x, zIndex: 9999 }}
 className={`min-w-[190px] bg-ps-surface bg-ps-surface border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl py-1.5 animate-scaleUp backdrop-blur-md ${
 msgContextMenu.openUpward ? 'origin-bottom-left' : 'origin-top-left'
 }`}
 >
 {/* Copy text */}
 <button
 type="button"
 onClick={() => {
 if (msgContextMenu.message?.body) {
 navigator.clipboard.writeText(msgContextMenu.message.body).catch(() => {})
 setToast?.({ type: 'success', message: 'Message copied to clipboard' })
 }
 setMsgContextMenu(p => ({ ...p, isOpen: false }))
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
 </svg>
 <span>Copy text</span>
 </button>

 {/* Select message */}
 <button
 type="button"
 onClick={() => {
 setIsSelectionMode(true)
 toggleSelectMessage(msgContextMenu.message.id)
 setMsgContextMenu(p => ({ ...p, isOpen: false }))
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
 </svg>
 <span>Select message</span>
 </button>

 <div className="my-1 border-t border-slate-100 dark:border-slate-700/60" />

 {/* Delete message */}
 <button
 type="button"
 onClick={() => {
 promptDeleteMessage(msgContextMenu.message)
 setMsgContextMenu(p => ({ ...p, isOpen: false }))
 }}
 className="w-full px-4 py-2.5 flex items-center gap-3 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
 >
 <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
 </svg>
 <span>Delete message</span>
 </button>
 </div>
 )}
 </div>
 )
}

export default ScrapedChats
