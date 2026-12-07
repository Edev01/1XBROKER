import { coveredFrom, dayNumber, dayStart, isSale, middle, typeSlot } from './feedStats'
import { DISTRICTS, LOTS } from './townLayout'

export const TYPE_NAMES = ['House', 'Plot', 'Flat', 'Commercial', 'Other']

/** Buildings are taller for higher prices, compared with the same type and purpose only. */
const withHeights = (items) => {
  const groups = new Map()
  items.forEach((item) => {
    if (!(item.price > 0)) return
    const key = `${item.slot}${item.purpose === 'RENT'}`
    groups.set(key, [...(groups.get(key) || []), item.price])
  })
  groups.forEach((prices) => prices.sort((a, b) => a - b))
  return (item) => {
    const prices = groups.get(`${item.slot}${item.purpose === 'RENT'}`)
    return item.price > 0 && prices.length > 1 ? prices.indexOf(item.price) / (prices.length - 1) : 0.4
  }
}

/**
 * The busiest areas of the period as neighbourhoods, with the newest listings of each as buildings.
 * With nothing in the period, it moves back to end on the day of the newest listing, and `moved` says so.
 * `ready` is false while some of those days are still loading.
 */
export const townView = (rows, complete, days, now = Date.now()) => {
  const today = dayNumber(now)
  const dated = rows.filter((r) => r.time <= now)
  const within = (end) => dated.filter((r) => dayNumber(r.time) > end - days && dayNumber(r.time) <= end)
  let end = today
  let inside = within(end)
  const moved = !inside.length && dated.length > 0
  if (moved) {
    end = dated.reduce((max, r) => Math.max(max, dayNumber(r.time)), -Infinity)
    inside = within(end)
  }

  const areas = new Map()
  inside.forEach((row) => {
    if (!row.area) return
    const key = `${row.area}|${row.city}`.toLowerCase()
    if (!areas.has(key)) areas.set(key, { key, name: row.area, city: row.city, rows: [] })
    areas.get(key).rows.push(row)
  })
  const busiest = [...areas.values()].sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)).slice(0, DISTRICTS)
  const districts = busiest.map((area) => ({
    ...area,
    items: [...area.rows].sort((a, b) => b.time - a.time).slice(0, LOTS).reverse()
      .map((row) => ({ ...row, slot: typeSlot(row.type) })),
    sale: area.rows.filter(isSale).length,
    rent: area.rows.filter((r) => r.purpose === 'RENT').length,
    medianPrice: middle(area.rows.filter((r) => isSale(r) && r.price > 0).map((r) => r.price)),
    medianRent: middle(area.rows.filter((r) => r.purpose === 'RENT' && r.price > 0).map((r) => r.price)),
  }))
  const heightOf = withHeights(districts.flatMap((d) => d.items))
  districts.forEach((d) => d.items.forEach((item) => { item.tall = heightOf(item) }))

  return {
    ready: coveredFrom(rows, complete) <= end - days + 1,
    moved,
    end,
    startMs: dayStart(end - days + 1),
    endMs: moved ? dayStart(end + 1) : now,
    times: inside.map((r) => r.time),
    newestId: districts.flatMap((d) => d.items).reduce((best, item) => (item.time > (best?.time ?? -Infinity) ? item : best), null)?.id,
    districts,
    areaCount: areas.size,
  }
}
