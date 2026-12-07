import { useState } from 'react'

const KEY = 'datalou_period'

/** `text` fits after "new listings", `before` after "more than". */
export const PERIODS = [
  { id: 'day', label: 'Day', days: 1, text: 'today', before: 'this time yesterday' },
  { id: 'week', label: 'Week', days: 7, text: 'in the last 7 days', before: 'the 7 days before' },
  { id: 'month', label: 'Month', days: 30, text: 'in the last 30 days', before: 'the 30 days before' },
]

/** The chosen period is remembered in this browser. A week to begin with. */
export const usePeriod = () => {
  const [period, setPeriod] = useState(() => PERIODS.find((p) => p.id === localStorage.getItem(KEY)) || PERIODS[1])
  return [period, (next) => {
    setPeriod(next)
    try { localStorage.setItem(KEY, next.id) } catch { /* the choice lasts for this visit */ }
  }]
}
