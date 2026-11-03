const pad2 = (n) => String(n).padStart(2, '0')

export const pktNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value),
    month: Number(parts.find((p) => p.type === 'month')?.value),
    day: Number(parts.find((p) => p.type === 'day')?.value),
  }
}

export const pktYmd = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`
}

export const addDaysYmd = (ymd, delta) => {
  const [y, m, d] = String(ymd).split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + Number(delta)))
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`
}

export const monthStartYmd = () => {
  const { year, month } = pktNow()
  return `${year}-${pad2(month)}-01`
}

export const RANGE_PRESETS = [
  { id: 'month', label: 'This month' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom range' },
]

export const usageOptsFromRange = ({ preset, from, to, userId } = {}) => {
  const today = pktYmd()
  const opts = {}
  if (userId != null && userId !== '' && userId !== 'all') opts.userId = userId
  if (preset === 'all') return { ...opts, all: true }
  if (preset === 'last7') return { ...opts, from: addDaysYmd(today, -6), to: today }
  if (preset === 'last30') return { ...opts, from: addDaysYmd(today, -29), to: today }
  if (preset === 'custom') {
    const start = from || monthStartYmd()
    const end = to || today
    return { ...opts, from: start <= end ? start : end, to: start <= end ? end : start }
  }
  const now = pktNow()
  return { ...opts, year: now.year, month: now.month }
}
