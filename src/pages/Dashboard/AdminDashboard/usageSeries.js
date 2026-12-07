import { useEffect, useState } from 'react'
import { adminApi } from '../../../api'
import { dayLabel } from '../../../features/dashboard/feedStats'
import { addDaysYmd, pktYmd } from '../../../utils/apiHitsRange'

const DAY_MS = 864e5
const REFRESH_MS = 2 * 60 * 1000

const toRow = (name, full, row) => {
  const hits = Number(row?.hits) || 0
  // Without a count of successes the split is unknown, so everything goes in one bar
  const ok = row?.ok == null ? hits : Math.min(Number(row.ok) || 0, hits)
  return { name, full, hits, ok, failed: hits - ok }
}

/** Whole days since 1970 for a row such as { key: '2026-12-07' } or { label: '7 Dec 2026' }. NaN when it names no day. */
const dayOf = (row) => {
  const ymd = [row.key, row.day, row.date, row.label].map(String).find((v) => /^\d{4}-\d{2}-\d{2}/.test(v))
  if (ymd) return Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`) / DAY_MS
  const label = String(row.label || '')
  return /^\d{1,2} [A-Za-z]{3,9},? \d{4}$|^[A-Za-z]{3,9} \d{1,2},? \d{4}$/.test(label) ? Date.parse(`${label} UTC`) / DAY_MS : NaN
}

/**
 * Daily requests, oldest first. Days the server leaves out had no requests and count as zero.
 * Null when the answer is not split by day.
 */
export const dailyRows = (usage, from, to) => {
  const rows = Array.isArray(usage?.byPeriod) ? usage.byPeriod : []
  if (!rows.length || (usage.grain && usage.grain !== 'day')) return null
  const byDay = new Map(rows.map((row) => [dayOf(row), row]))
  const known = [...byDay.keys()]
  if (known.some(Number.isNaN)) return null
  const first = from ? Date.parse(from) / DAY_MS : Math.min(...known)
  const last = to ? Date.parse(to) / DAY_MS : Math.max(...known)
  return Array.from({ length: last - first + 1 }, (_, i) => (
    toRow(dayLabel(first + i), dayLabel(first + i, { weekday: 'short', day: 'numeric', month: 'short' }), byDay.get(first + i))
  ))
}

/** Requests per month, oldest first. */
export const monthlyRows = (usage) => {
  const rows = Array.isArray(usage?.byMonth) ? usage.byMonth : []
  const monthOf = (row) => Date.parse(`1 ${row.label} UTC`)
  return [...rows]
    .sort((a, b) => (monthOf(a) || 0) - (monthOf(b) || 0))
    .map((row) => toRow(row.label, row.label, row))
}

const hitsOf = (usage) => {
  if (usage?.hits != null) return Number(usage.hits)
  return Array.isArray(usage?.byPeriod) ? usage.byPeriod.reduce((sum, row) => sum + (Number(row.hits) || 0), 0) : null
}

const load = async (from, to) => {
  const payload = await adminApi.getUsage({ from, to })
  return payload?.data || payload
}

/**
 * AI requests in the last `days` days and in the same number of days before.
 * `rows` always covers at least a week, because one day is not a graph.
 * Undefined while loading, null when the server did not answer.
 */
export const usePeriodUsage = (days) => {
  const [results, setResults] = useState({})
  useEffect(() => {
    let live = true
    const refresh = async () => {
      if (document.hidden) return
      const today = pktYmd()
      const back = (count) => addDaysYmd(today, -count)
      const graphFrom = back(Math.max(days, 7) - 1)
      try {
        const [current, before, graph] = await Promise.all([
          load(back(days - 1), today),
          load(back(days * 2 - 1), back(days)),
          days < 7 ? load(graphFrom, today) : null,
        ])
        if (live) {
          setResults((prev) => ({
            ...prev,
            [days]: { hits: hitsOf(current), before: hitsOf(before), rows: dailyRows(graph || current, graphFrom, today) },
          }))
        }
      } catch {
        // The last known figures stay on screen
        if (live) setResults((prev) => ({ ...prev, [days]: prev[days] ?? null }))
      }
    }
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [days])
  return results[days]
}
