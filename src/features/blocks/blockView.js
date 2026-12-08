import { coveredFrom, dayNumber, hourOfDay, isSale, middle, typeSlot } from '../dashboard/feedStats'

export const TYPES = [
  { one: 'House', many: 'Houses', filter: 'House' },
  { one: 'Plot', many: 'Plots', filter: 'Plot' },
  { one: 'Flat', many: 'Flats', filter: 'Flat' },
  { one: 'Commercial', many: 'Commercial', filter: 'Commercial' },
  { one: 'Other', many: 'Other types', filter: null },
]

export const isPricedSale = (row) => isSale(row) && row.price > 0

/** "9 pm", in Pakistan time. */
export const hourLabel = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`

/**
 * The listings of the period, one block each, newest first, and what they add up to.
 * With nothing in the period, it moves back to end on the day of the newest listing, and `moved` says so.
 * `ready` is false while some of those days are still loading.
 */
export const blockView = (rows, complete, days, now = Date.now()) => {
  const within = (end) => rows.filter((r) => dayNumber(r.time) > end - days && dayNumber(r.time) <= end)
  let end = dayNumber(now)
  let inside = within(end)
  const moved = !inside.length && rows.length > 0
  if (moved) {
    end = rows.reduce((max, r) => Math.max(max, dayNumber(r.time)), -Infinity)
    inside = within(end)
  }
  const blocks = inside
    .map((r) => ({ ...r, slot: typeSlot(r.type), hour: Math.floor(hourOfDay(r.time)), areaKey: r.area ? `${r.area}|${r.city}`.toLowerCase() : '' }))
    .sort((a, b) => b.time - a.time)

  const areas = new Map()
  const hours = Array(24).fill(0)
  const types = TYPES.map((type, slot) => ({ ...type, slot, count: 0 }))
  blocks.forEach((b) => {
    hours[b.hour] += 1
    types[b.slot].count += 1
    if (!b.areaKey) return
    if (!areas.has(b.areaKey)) areas.set(b.areaKey, { key: b.areaKey, name: b.area, city: b.city, count: 0 })
    areas.get(b.areaKey).count += 1
  })

  return {
    blocks,
    end,
    moved,
    ready: coveredFrom(rows, complete) <= end - days + 1,
    areas: [...areas.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    hours,
    peakHour: hours.indexOf(Math.max(...hours)),
    types: types.filter((t) => t.count).sort((a, b) => b.count - a.count),
    priced: blocks.filter(isPricedSale).length,
    medianPrice: middle(blocks.filter(isPricedSale).map((b) => b.price)),
    medianRent: middle(blocks.filter((b) => b.purpose === 'RENT' && b.price > 0).map((b) => b.price)),
  }
}
