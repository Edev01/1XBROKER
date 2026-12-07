import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { CHATS_PAGE_SIZE, getLoggedInUserId, qrApi, scrapedChatsApi } from '../../api'
import { API_BASE_URL } from '../../config'
import { extractList, normalizeChat, normalizeMessage } from './messageData'

const CHAT_SYNC_INTERVALS_MS = [30000, 90000, 150000]
const CHAT_SYNC_SAME_HITS = 3
const MESSAGES_PAGE_SIZE = 20

/** Loads chats and messages, keeps them fresh, and runs every inbox action. */
export const useInbox = ({ setToast }) => {
  const messagesEndRef = useRef(null)
  const messagesContainerRef = useRef(null)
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

  // Persist pinned chats
  useEffect(() => {
    localStorage.setItem('pinned_chat_jids', JSON.stringify(pinnedJids))
  }, [pinnedJids])

  // Escape leaves message selection or search. Menus and dialogs handle their own.
  useEffect(() => {
    if (!isSelectionMode && !isSearchOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || confirmModal.isOpen) return
      if (isSelectionMode) {
        setIsSelectionMode(false)
        setSelectedMessageIds([])
      } else {
        setIsSearchOpen(false)
        setMessageSearchQuery('')
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isSelectionMode, isSearchOpen, confirmModal.isOpen])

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
          setError(err.message || 'Could not load your chats')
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

  // Infinite Scroll: append next page when user scrolls to bottom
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

  // The chat on screen. Replies for a chat that is no longer open are ignored.
  const openChatRef = useRef('')

  const loadMessages = useCallback(async (chatId) => {
    openChatRef.current = chatId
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
      const payload = await scrapedChatsApi.getMessages(chatId, { limit: MESSAGES_PAGE_SIZE })
      if (openChatRef.current !== chatId) return
      const { list, hasMore } = parseMessagesResponse(payload)
      setMessages(list)
      setHasMoreOlder(hasMore || list.length >= MESSAGES_PAGE_SIZE)
    } catch (err) {
      if (openChatRef.current !== chatId) return
      setMessages([])
      setHasMoreOlder(false)
      setMessageError(err.message || 'Failed to load messages')
    } finally {
      if (openChatRef.current === chatId) setLoadingMessages(false)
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
        limit: MESSAGES_PAGE_SIZE,
        beforeId,
      })
      if (openChatRef.current !== selectedChatId) return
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
      setHasMoreOlder(hasMore || older.length >= MESSAGES_PAGE_SIZE)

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
      socket = io(API_BASE_URL, {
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

  // Server-side in-chat search — first 20, then scroll for more (covers all matches via pages)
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
  // Toggle Single Message Selection
  const toggleSelectMessage = (messageId) => {
    setSelectedMessageIds(prev =>
      prev.includes(messageId)
        ? prev.filter(id => id !== messageId)
        : [...prev, messageId]
    )
  }

  // Toggle Select All Messages
  const toggleSelectAllMessages = () => {
    if (selectedMessageIds.length === messages.length) {
      setSelectedMessageIds([])
    } else {
      setSelectedMessageIds(messages.map(m => m.id))
    }
  }

  // Exit Selection Mode
  const handleCancelSelectionMode = () => {
    setIsSelectionMode(false)
    setSelectedMessageIds([])
  }

  // Close Active Chat
  const handleCloseChat = () => {
    setSelectedChatId('')
    setIsSearchOpen(false)
    setMessageSearchQuery('')
    setIsSelectionMode(false)
    setSelectedMessageIds([])
    setShowMobileMessages(false)
  }

  const toggleChatSelection = (chat) => {
    if (!chat?.jid || monitoringIds.includes(chat.jid)) return

    setSelectedJids(prev => (
      prev.includes(chat.jid)
        ? prev.filter(id => id !== chat.jid)
        : [...prev, chat.jid]
    ))
  }

  const clearChatListSelection = () => {
    setSelectedJids([])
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
      setToast?.({ type: 'success', message: `${jidsToUnmonitor.length} chat${jidsToUnmonitor.length > 1 ? 's' : ''} no longer monitored` })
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
    const title = isSingle ? `Delete "${chatName || 'Chat'}"?` : `Delete ${jids.length} selected chats?`
    const message = isSingle
      ? 'This chat and all of its saved messages will be permanently deleted.'
      : `All ${jids.length} selected chats and their saved messages will be permanently deleted.`

    setConfirmModal({
      isOpen: true,
      title,
      message,
      confirmText: isSingle ? 'Delete chat' : `Delete ${jids.length} chats`,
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
        message: `${jids.length} chat${jids.length > 1 ? 's' : ''} deleted`,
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
      title: 'Delete message?',
      message: 'This saved message will be permanently deleted.',
      confirmText: 'Delete message',
      isLoading: false,
      onConfirm: () => executeDeleteMessages([message.id]),
    })
  }

  const promptDeleteSelectedMessages = () => {
    if (selectedMessageIds.length === 0) return
    const isSingle = selectedMessageIds.length === 1
    setConfirmModal({
      isOpen: true,
      title: isSingle ? 'Delete 1 selected message?' : `Delete ${selectedMessageIds.length} selected messages?`,
      message: isSingle ? 'This saved message will be permanently deleted.' : `These ${selectedMessageIds.length} saved messages will be permanently deleted.`,
      confirmText: 'Delete messages',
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
      title: `Clear messages in "${chat.name}"?`,
      // Only the messages loaded on screen are sent for deletion, so say so
      message: hasMoreOlder
        ? `The ${messages.length} messages loaded on screen will be permanently deleted. Older messages in this chat are kept.`
        : `All ${messages.length} saved messages in this chat will be permanently deleted.`,
      confirmText: 'Clear messages',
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
          ? 'Messages cleared'
          : `${messageIds.length} message${messageIds.length > 1 ? 's' : ''} deleted`,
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
      setToast?.({ type: 'success', message: `"${chat.name}" pinned to top` })
    }
  }

  const handleToggleMonitorSingle = async (chat) => {
    if (!chat?.jid) return
    const jid = chat.jid
    setMonitoringIds(prev => Array.from(new Set([...prev, jid])))

    if (chat.isMonitored) {
      updateMonitorState([jid], false)
      try {
        await scrapedChatsApi.unmonitorChats([jid])
        setToast?.({ type: 'success', message: `"${chat.name}" is no longer monitored` })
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
        title: `Clear messages in "${chat.name}"?`,
        message: `All ${ids.length} saved messages in this chat will be permanently deleted.`,
        confirmText: 'Clear messages',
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
    promptDeleteChats([chat.jid], chat.name)
  }

  return {
    visibleChats, selectedChat, selectedChatId, setSelectedChatId, searchTerm, setSearchTerm, chatFilter, filterLoading,
    loadingChats, loadingMoreChats, hasMoreActiveChats, activeChatsTotal, unfilteredAllChatsTotal,
    monitoredChatsTotal: monitoredChatsTotal || monitoredChats.length, messagesTotal,
    lastSyncedAt, lastSyncNote, error, scrapeHealthDetails, pinnedJids,
    selectedJids, selectedJidSet, selectedUnmonitoredJids, selectedMonitoredJids, allVisibleSelected, monitoringIds, deletingJids,
    chatListContainerRef, handleChatListScroll, handleFilterChange, handleSelectChat, handleCloseChat, refreshChats,
    toggleChatSelection, toggleVisibleSelection, clearChatListSelection, handleMonitorSelected, handleUnmonitorSelected,
    promptDeleteChats, togglePinChat, handleToggleMonitorSingle, handleClearChatFromDropdown, handleDeleteChatFromDropdown,
    messages, loadingMessages, messageError, messagesContainerRef, messagesEndRef, olderSentinelRef, handleMessagesScroll,
    loadMessages, loadOlderMessages, loadingOlder, hasMoreOlder, highlightedMsgId, deletingMessageIds,
    isSelectionMode, setIsSelectionMode, selectedMessageIds, setSelectedMessageIds, selectedMsgIdSet, toggleSelectMessage,
    toggleSelectAllMessages, handleCancelSelectionMode, promptDeleteMessage, promptDeleteSelectedMessages, promptClearChat,
    isSearchOpen, setIsSearchOpen, searchInputRef, messageSearchQuery, setMessageSearchQuery, searchResults, setSearchResults,
    searchingMessages, loadingMoreSearch, setHasMoreSearch, handleSearchResultsScroll, handleJumpToMessage,
    confirmModal, closeConfirmModal, showMobileMessages, setShowMobileMessages,
  }
}
