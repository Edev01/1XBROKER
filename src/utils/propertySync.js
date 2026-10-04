/**
 * Cross-page sync for property status + favourite flags.
 * Search and Favorites both read/write here so UI stays aligned in-session.
 */

const listeners = new Set()
const statusById = new Map()
const favouriteById = new Map()

const toKey = (id) => {
  if (id == null || id === '') return null
  return String(id)
}

export function subscribePropertySync(listener) {
  if (typeof listener !== 'function') return () => {}
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit(patch) {
  listeners.forEach((fn) => {
    try {
      fn(patch)
    } catch (_) { /* ignore subscriber errors */ }
  })
}

/** Seed sync maps from API only when no live patch exists yet. */
export function rememberPropertyState(property) {
  const key = toKey(property?.id)
  if (!key) return
  if (property.status != null && property.status !== '' && !statusById.has(key)) {
    statusById.set(key, String(property.status).toUpperCase())
  }
  if (typeof property.isFavourite === 'boolean' && !favouriteById.has(key)) {
    favouriteById.set(key, property.isFavourite)
  }
}

/** Overlay any known sync state onto a property card. */
export function applyPropertySync(property) {
  if (!property || property.id == null) return property
  const key = toKey(property.id)
  let next = property
  if (statusById.has(key)) {
    next = { ...next, status: statusById.get(key) }
  }
  if (favouriteById.has(key)) {
    next = { ...next, isFavourite: favouriteById.get(key) }
  }
  return next
}

/** Remember + overlay for a list from API. */
export function syncPropertiesFromApi(list) {
  if (!Array.isArray(list)) return []
  return list.map((item) => {
    rememberPropertyState(item)
    return applyPropertySync(item)
  })
}

/**
 * Publish a live patch (status and/or isFavourite) to all subscribers.
 * Optional `property` lets Favorites insert a newly favourited card from Search.
 */
export function publishPropertyPatch(propertyId, patch = {}) {
  const key = toKey(propertyId)
  if (!key) return null

  const next = { propertyId: key }
  if (patch.status != null && patch.status !== '') {
    const status = String(patch.status).toUpperCase()
    statusById.set(key, status)
    next.status = status
  }
  if (typeof patch.isFavourite === 'boolean') {
    favouriteById.set(key, patch.isFavourite)
    next.isFavourite = patch.isFavourite
  }
  if (patch.property && typeof patch.property === 'object') {
    next.property = applyPropertySync({ ...patch.property, id: patch.property.id ?? key })
  }
  if (next.status == null && next.isFavourite == null) return null
  emit(next)
  return next
}
