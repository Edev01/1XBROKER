import { useEffect, useSyncExternalStore } from 'react'
import { openFeed } from './feedStore'

const FRESH_MS = 60 * 1000
const REFRESH_MS = 2 * 60 * 1000

/** The saved feed at once, then kept up to date while the dashboard is on screen. */
export const useDashboardData = (userId) => {
  const feed = openFeed(userId)
  const state = useSyncExternalStore(feed.subscribe, feed.getState)

  useEffect(() => {
    const update = () => { if (!document.hidden) feed.refreshIfOlderThan(FRESH_MS) }
    update()
    const timer = setInterval(update, REFRESH_MS)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [feed])

  return { ...state, retry: feed.refresh, needDays: feed.needDays }
}
