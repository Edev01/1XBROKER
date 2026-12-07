import { DEFAULT_FILTERS, formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'

/** Saved in this browser only: the server has nowhere to keep them. */
const MAX_SAVED = 10
const FIELDS = Object.keys(DEFAULT_FILTERS).filter((key) => !['status', 'sortBy', 'priceFlagged'].includes(key))
const keyFor = (userId) => `datalou_saved_searches_${userId}`

const pick = (filters) => Object.fromEntries(FIELDS.map((key) => [key, filters?.[key] ?? DEFAULT_FILTERS[key]]))
const idOf = (filters) => JSON.stringify(Object.values(pick(filters)).map((v) => String(v).trim().toLowerCase()))

export const readSavedSearches = (userId) => {
  try {
    const list = JSON.parse(localStorage.getItem(keyFor(userId)) || '[]')
    return Array.isArray(list) ? list.filter((s) => s?.id && s.filters) : []
  } catch {
    return []
  }
}

const write = (userId, list) => {
  localStorage.setItem(keyFor(userId), JSON.stringify(list))
  return list
}

export const isSearchSaved = (list, filters) => list.some((s) => s.id === idOf(filters))

/** Newest first. Throws when the limit is reached or the browser refuses to store it. */
export const addSavedSearch = (userId, filters) => {
  const list = readSavedSearches(userId)
  if (isSearchSaved(list, filters)) return list
  if (list.length >= MAX_SAVED) throw new Error(`You can save up to ${MAX_SAVED} searches. Remove one first.`)
  return write(userId, [{ id: idOf(filters), filters: pick(filters), seenAt: Date.now() }, ...list])
}

export const removeSavedSearch = (userId, filters) => (
  write(userId, readSavedSearches(userId).filter((s) => s.id !== idOf(filters)))
)

/** Running a saved search marks its current matches as seen. */
export const markSearchSeen = (userId, filters) => {
  const list = readSavedSearches(userId)
  if (!isSearchSaved(list, filters)) return list
  return write(userId, list.map((s) => (s.id === idOf(filters) ? { ...s, seenAt: Date.now() } : s)))
}

const range = (min, max, format, unit = '') => {
  if (!min && !max) return ''
  const text = min && max ? `${format(min)} to ${format(max)}` : min ? `From ${format(min)}` : `Up to ${format(max)}`
  return `${text}${unit}`
}

/** { title, detail } in plain words, for example "DHA Phase 6" and "House, for sale, up to 3 Cr". */
export const describeSearch = (filters) => {
  const city = filters.city !== 'All Cities' ? filters.city : ''
  const location = String(filters.location || '').trim()
  const type = filters.propertyType !== 'All' ? filters.propertySubType || filters.propertyType : ''
  return {
    title: location || city || type || 'All listings',
    detail: [
      location || city ? type : '',
      { Buy: 'For sale', Rent: 'For rent' }[filters.purpose],
      location ? city : '',
      range(filters.priceMin, filters.priceMax, formatPriceRangeLabel),
      range(filters.areaMin, filters.areaMax, String, ` ${filters.areaUnit}`),
    ].filter(Boolean).join(', '),
  }
}
