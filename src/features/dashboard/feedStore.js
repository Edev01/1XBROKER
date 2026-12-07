import { scrapedChatsApi } from '../../api'
import { isTemporary } from '../../lib/retry'
import { dayNumber } from './feedStats'
import { explainError, searchPage } from './searchPage'

/**
 * The agent's listings feed. It lives outside React, so leaving the dashboard doesn't restart it.
 * The last known feed is kept in the browser and shown at once, then only what is new is fetched.
 */
const PREFIX = 'datalou_feed_'
const VERSION = 2
/** Two weeks are enough for every weekly figure. The rest loads when someone asks for 30 days. */
const FIRST_DAYS = 14
const KEEP_DAYS = 31
const FIRST_PAGE = 30
const PAGE = 200
/** 5,000 listings. Busy accounts may reach this before 30 days are covered. */
const MAX_PAGES = 25
/** More new listings than this since the last visit: start over instead of catching up. */
const MAX_CATCH_UP_PAGES = 5
const COUNTS_MS = 5 * 60 * 1000
const TOO_OLD_MS = 3 * 864e5
const RETRY_MS = [5000, 10000, 20000, 30000]

const EMPTY = {
  latest: null, // the six newest listings
  rows: [], // { id, time, area, city, type, purpose, price }, newest first
  cursor: null, // where older listings continue
  complete: false, // every listing on the account has been read
  checkedAt: 0, // when the newest listings were last confirmed
  countsAt: 0,
  flagged: undefined, // undefined while loading, null when unavailable
  chats: undefined, // { total, monitored, messages }
  busy: false,
  error: '',
  retrying: false,
}

const slim = ({ property, time, type, purpose }) => {
  const area = String(property.areaName || '').trim()
  const isPlace = area && !/^(unknown|n\/?a|none|null)$/i.test(area) && area.toLowerCase() !== String(property.city).toLowerCase()
  return {
    id: property.id, time, type, purpose, price: Number(property.price) || 0,
    area: isPlace ? area : '', city: property.city,
  }
}

const ROW = ['id', 'time', 'area', 'city', 'type', 'purpose', 'price']
const pack = (row) => ROW.map((key) => row[key])
const unpack = (values) => Object.fromEntries(ROW.map((key, i) => [key, values[i]]))

const readSaved = (userId) => {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + userId))
    if (saved?.v !== VERSION || Date.now() - saved.checkedAt > TOO_OLD_MS) return EMPTY
    const { latest, cursor, complete, checkedAt, flagged, chats } = saved
    return { ...EMPTY, latest, cursor, complete, checkedAt, flagged, chats, rows: saved.rows.map(unpack) }
  } catch {
    return EMPTY
  }
}

const createFeed = (userId) => {
  let state = readSaved(userId)
  let wantedDays = FIRST_DAYS
  let running = null
  let failures = 0
  let retryTimer = null
  let closed = false
  let checkedThisVisit = false
  const listeners = new Set()

  const set = (patch) => {
    if (closed) return
    state = { ...state, ...patch }
    listeners.forEach((notify) => notify())
  }

  const save = () => {
    if (closed || !state.checkedAt) return
    const oldest = state.rows.length ? dayNumber(state.rows[0].time) - KEEP_DAYS : 0
    const { latest, cursor, complete, checkedAt, flagged, chats } = state
    // A figure that failed is asked for again next time
    const known = (value) => value ?? undefined
    try {
      localStorage.setItem(PREFIX + userId, JSON.stringify({
        v: VERSION, latest, cursor, complete, checkedAt, flagged: known(flagged), chats: known(chats),
        rows: state.rows.filter((r) => dayNumber(r.time) >= oldest).map(pack),
      }))
    } catch {
      localStorage.removeItem(PREFIX + userId) // no room: the next visit loads from the server
    }
  }

  const readPage = async (limit, afterId, offset) => {
    const res = await searchPage({ limit, offset, skipCount: offset > 0, afterId })
    return { ...res, cursor: afterId && res.cursor >= afterId ? null : res.cursor }
  }
  const dated = (items) => items.filter((item) => !Number.isNaN(item.time)).map(slim)

  /** Reads from the newest listing down to the ones already known. */
  const loadNewest = async (onFirstPage) => {
    const known = new Set(state.rows.map((r) => r.id))
    const seen = new Set()
    let fresh = []
    let cursor = null
    for (let page = 0; page < MAX_CATCH_UP_PAGES; page += 1) {
      const res = await readPage(page === 0 ? FIRST_PAGE : PAGE, cursor, seen.size)
      if (closed) return
      const items = res.items.filter(({ property }) => !seen.has(property.id) && seen.add(property.id))
      if (page === 0) {
        set({ latest: items.slice(0, 6).map((item) => item.property), error: '', retrying: false })
        onFirstPage()
      }
      const joined = items.some(({ property }) => known.has(property.id))
      fresh = [...fresh, ...dated(items.filter(({ property }) => !known.has(property.id)))]
      cursor = res.cursor
      if (joined) {
        set({ rows: [...fresh, ...state.rows], checkedAt: Date.now() })
        return
      }
      if (!cursor || !known.size) break
    }
    set({ rows: fresh, cursor, complete: !cursor, checkedAt: Date.now() })
  }

  /** Continues backwards until the wanted days are covered. Every page is shown as it arrives. */
  const loadOlder = async () => {
    for (let page = Math.floor(state.rows.length / PAGE); page < MAX_PAGES && state.cursor && !closed; page += 1) {
      const { rows } = state
      const newest = Math.min(dayNumber(Date.now()), rows.length ? dayNumber(rows[0].time) : Infinity)
      if (rows.length && dayNumber(rows[rows.length - 1].time) < newest - wantedDays) return
      const res = await readPage(PAGE, state.cursor, rows.length)
      const have = new Set(state.rows.map((r) => r.id))
      set({
        rows: [...state.rows, ...dated(res.items).filter((r) => !have.has(r.id))],
        cursor: res.items.length ? res.cursor : null,
        complete: !res.cursor,
      })
    }
  }

  /** One request at a time. A figure that fails keeps its last value. */
  const loadCounts = async () => {
    if (Date.now() - state.countsAt < COUNTS_MS) return
    const steps = {
      flagged: async () => {
        const res = await searchPage({ priceFlagged: true, limit: PAGE, offset: 0 })
        return res.total == null ? null : { total: res.total, rows: dated(res.items).map(({ time }) => ({ time })), complete: !res.cursor }
      },
      chats: async () => {
        const res = await scrapedChatsApi.getChatStats()
        return res?.data || res || null
      },
    }
    let allLoaded = true
    for (const [key, load] of Object.entries(steps)) {
      if (closed) return
      try {
        set({ [key]: await load() })
      } catch {
        allLoaded = false
        set({ [key]: state[key] ?? null })
      }
    }
    if (allLoaded) set({ countsAt: Date.now() })
  }

  const run = async (work) => {
    clearTimeout(retryTimer)
    checkedThisVisit = true
    set({ busy: true })
    try {
      await work()
      failures = 0
      set({ busy: false, error: '', retrying: false })
    } catch (err) {
      const again = isTemporary(err)
      set({ busy: false, error: explainError(err), retrying: again })
      if (again && listeners.size) {
        retryTimer = setTimeout(() => refresh(), RETRY_MS[Math.min(failures, RETRY_MS.length - 1)])
        failures += 1
      }
    }
    save()
  }

  const start = (work) => {
    if (!running && !closed) running = run(work).finally(() => { running = null })
    return running
  }

  const refresh = () => start(async () => {
    let counts = Promise.resolve()
    await loadNewest(() => { counts = loadCounts() })
    await Promise.all([loadOlder(), counts])
  })

  return {
    userId,
    getState: () => state,
    subscribe: (notify) => {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
        if (!listeners.size) clearTimeout(retryTimer)
      }
    },
    refresh,
    /** Opening the app always checks. Coming back to the dashboard moments later doesn't. */
    refreshIfOlderThan: (ms) => { if (!checkedThisVisit || Date.now() - state.checkedAt > ms || state.error) refresh() },
    /** A load in progress picks up the longer period by itself. */
    needDays: (days) => {
      if (days <= wantedDays) return
      wantedDays = days
      if (state.checkedAt) start(loadOlder)
    },
    close: () => {
      closed = true
      clearTimeout(retryTimer)
    },
  }
}

let current = null

export const openFeed = (userId) => {
  if (current?.userId !== userId) {
    current?.close()
    current = createFeed(userId)
  }
  return current
}

/** Signing out removes the saved listings from this browser. */
export const forgetFeeds = () => {
  current?.close()
  current = null
  Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).forEach((key) => localStorage.removeItem(key))
}
