import { useEffect, useState } from 'react'
import { mlSearchApi } from '../../api'
import { pktYmd } from '../../utils/apiHitsRange'

const PAGE_SIZES = [200, 200, 100]

const rowsOf = (res) => (
  [res?.results, res?.data?.results, res?.data, res?.properties, res?.data?.properties].find(Array.isArray) || []
)

const postedOn = (row) => {
  const date = new Date(row.created_at || row.createdAt || NaN)
  return Number.isNaN(date.getTime()) ? '' : pktYmd(date)
}

/**
 * Total listings, and how many arrived today (Pakistan time).
 * The server has no "new today" figure, so the newest listings are counted, up to 500.
 * A figure that can't be loaded stays null and is not shown.
 */
export const useHomeStats = (enabled) => {
  const [stats, setStats] = useState({ loading: true, total: null, today: null, todayCapped: false })

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    const load = async () => {
      const today = pktYmd()
      const seen = new Set()
      let total = null
      let count = 0
      let cursor = null
      let offset = 0
      try {
        for (const [index, limit] of PAGE_SIZES.entries()) {
          const res = await mlSearchApi.dashboardSearch({
            status: 'ALL', sortBy: 'Newest First', limit, offset, skipCount: index > 0, afterId: cursor,
          })
          if (!active) return
          const rows = rowsOf(res).filter((row) => {
            const id = row.listing_id || row.id
            if (seen.has(id)) return false
            seen.add(id)
            return true
          })
          if (index === 0) {
            const found = Number(res?.totalMatched ?? res?.count ?? res?.data?.totalMatched ?? res?.data?.total ?? res?.total)
            total = Number.isFinite(found) ? found : null
          }
          count += rows.filter((row) => postedOn(row) === today).length
          offset += rows.length
          cursor = Number(res?.nextCursor ?? res?.data?.nextCursor) || null
          const more = Boolean(cursor && (res?.hasMore === true || res?.data?.hasMore === true))
          // Stop once a page ends with an older listing: everything after it is older too
          if (!more || !rows.length || postedOn(rows[rows.length - 1]) !== today) {
            setStats({ loading: false, total, today: count, todayCapped: false })
            return
          }
        }
        setStats({ loading: false, total, today: count, todayCapped: true })
      } catch {
        if (active) setStats({ loading: false, total, today: null, todayCapped: false })
      }
    }
    load()
    return () => { active = false }
  }, [enabled])

  return stats
}
