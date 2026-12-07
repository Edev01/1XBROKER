/** Counts by day in Pakistan time (UTC+5, no daylight saving). */
const DAY_MS = 864e5
const PKT_MS = 5 * 36e5

/** Whole days since 1970 in Pakistan. Easy to compare and subtract. */
export const dayNumber = (ms) => Math.floor((ms + PKT_MS) / DAY_MS)

const timeOfDay = (ms) => (ms + PKT_MS) % DAY_MS
/** 13.5 is half past one in the afternoon in Pakistan. */
export const hourOfDay = (ms) => timeOfDay(ms) / 36e5

export const dayLabel = (day, options = { day: 'numeric', month: 'short' }) => (
  new Date(day * DAY_MS).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
)

/**
 * First day whose rows are all loaded. Rows arrive newest first, so the oldest loaded day
 * may be cut in half and is left out until everything has been read.
 */
export const coveredFrom = (rows, complete) => {
  if (complete) return -Infinity
  return rows.length ? dayNumber(rows[rows.length - 1].time) + 1 : Infinity
}

/**
 * Listings in the last `days` days, today included, against the same stretch just before it.
 * Both end at the same time of day, so an unfinished today doesn't look like a fall.
 * `ready` is false while part of the period is not loaded. `delta` is null until both parts are.
 * `series` is per day, or per hour when the period is one day.
 */
export const periodCount = (rows, from, days, now = Date.now()) => {
  const today = dayNumber(now)
  const start = today - days + 1
  const hourly = days === 1
  const series = Array(hourly ? Math.floor(timeOfDay(now) / 36e5) + 1 : days).fill(0)
  let count = 0
  let before = 0
  rows.forEach(({ time }) => {
    const day = dayNumber(time)
    if (day >= start && day <= today) {
      count += 1
      const slot = hourly ? Math.floor(timeOfDay(time) / 36e5) : day - start
      if (slot < series.length) series[slot] += 1
    } else if (day >= start - days && day < start && time <= now - days * DAY_MS) before += 1
  })
  return { count, series, ready: from <= start, delta: from <= start - days ? count - before : null }
}

/** Areas with the most new listings over the loaded part of the last `days` days. */
export const topAreas = (rows, from, days, limit = 5, now = Date.now()) => {
  const today = dayNumber(now)
  const start = Math.max(today - days + 1, from)
  if (start > today) return null
  const areas = new Map()
  rows.forEach((row) => {
    if (dayNumber(row.time) < start || !row.area) return
    // The same name can exist in several cities, such as DHA in Karachi and Lahore
    const key = `${row.area}|${row.city}`.toLowerCase()
    const entry = areas.get(key) || { name: row.area, city: row.city, count: 0 }
    entry.count += 1
    areas.set(key, entry)
  })
  return {
    days: today - start + 1,
    areas: [...areas.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit),
  }
}

const TYPES = [
  ['House', /house|villa|bungalow|home/i],
  ['Plot', /plot|land|file/i],
  ['Flat', /flat|apartment|portion|penthouse|studio/i],
  ['Commercial', /commercial|shop|office|warehouse|factory|building|plaza/i],
]
/** Place in the list of types, also its colour in every graph. 4 is anything else. */
export const typeSlot = (type) => {
  const slot = TYPES.findIndex(([, pattern]) => pattern.test(type))
  return slot < 0 ? TYPES.length : slot
}
/** The moment a day number begins in Pakistan. */
export const dayStart = (day) => day * DAY_MS - PKT_MS
const CRORE = 1e7
const PRICES = [
  ['Under 50 Lakh', 0.5 * CRORE], ['50 Lakh to 1 Cr', CRORE], ['1 to 2 Crore', 2 * CRORE],
  ['2 to 5 Crore', 5 * CRORE], ['5 to 10 Crore', 10 * CRORE], ['Over 10 Crore', Infinity],
]
export const middle = (prices) => (prices.length ? prices.sort((a, b) => a - b)[Math.floor(prices.length / 2)] : null)
export const isSale = (row) => row.purpose === 'SALE' || row.purpose === 'BUY'

/**
 * Everything the graphs need for the last `days` days. When nothing arrived in the last 30 days,
 * the period ends on the day of the newest listing instead, and `stale` says so.
 * `ready` is false while some of those days are still loading.
 */
export const marketView = (rows, from, days, now = Date.now()) => {
  const today = dayNumber(now)
  const newest = rows.reduce((max, r) => Math.max(max, dayNumber(r.time)), -Infinity)
  const stale = rows.length > 0 && newest <= today - 30
  const end = stale ? newest : today
  const wanted = end - days + 1
  const start = Math.min(end, Math.max(wanted, from))
  const inside = rows.filter((r) => dayNumber(r.time) >= start && dayNumber(r.time) <= end)

  const series = Array.from({ length: end - start + 1 }, (_, i) => ({ day: start + i, count: 0, sale: 0, rent: 0, types: [0, 0, 0, 0, 0] }))
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0, sale: 0, rent: 0, types: [0, 0, 0, 0, 0] }))
  const types = [...TYPES.map(([name]) => name), 'Other'].map((name, slot) => ({ name: name === 'Commercial' || name === 'Other' ? name : `${name}s`, slot, count: 0 }))
  const prices = PRICES.map(([name]) => ({ name, count: 0 }))
  const salePrices = []
  const rents = []
  inside.forEach((row) => {
    const day = series[dayNumber(row.time) - start]
    const hour = hours[Math.floor(timeOfDay(row.time) / 36e5)]
    for (const slot of [day, hour]) {
      slot.count += 1
      slot.types[typeSlot(row.type)] += 1
      if (isSale(row)) slot.sale += 1
      else if (row.purpose === 'RENT') slot.rent += 1
    }
    if (row.purpose === 'RENT' && row.price > 0) rents.push(row.price)
    if (row.type) types[typeSlot(row.type)].count += 1
    if (isSale(row) && row.price > 0) {
      prices[PRICES.findIndex(([, below]) => row.price < below)].count += 1
      salePrices.push(row.price)
    }
  })

  return {
    ready: from <= wanted,
    stale,
    start,
    end,
    today,
    shortened: start > wanted,
    total: inside.length,
    series,
    hours,
    types: types.filter((t) => t.count),
    prices,
    // Fewer than 24 when the period is today
    hoursSoFar: days === 1 && !stale ? Math.floor(timeOfDay(now) / 36e5) + 1 : 24,
    medianPrice: middle(salePrices),
    medianRent: middle(rents),
  }
}
