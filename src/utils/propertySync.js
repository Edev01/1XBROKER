/**
 * Cross-page sync for property status + favourite flags.
 * Live patches keep Search ↔ Favorites aligned; server/API remains source of truth on fetch.
 */

const listeners = new Set()
const statusById = new Map()
const favouriteById = new Map()

const toKey = (id) => {
  if (id == null || id === '') return null
  return String(id)
}

export function clearPropertySync() {
  statusById.clear()
  favouriteById.clear()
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

/** Force-write server/API truth into sync maps (overwrites live patches). */
export function hydratePropertyState(property) {
  const key = toKey(property?.id)
  if (!key) return
  if (property.status != null && property.status !== '') {
    statusById.set(key, String(property.status).toUpperCase())
  }
  if (typeof property.isFavourite === 'boolean') {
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

/** Hydrate maps from API list, then overlay (server wins). */
export function syncPropertiesFromApi(list) {
  if (!Array.isArray(list)) return []
  return list.map((item) => {
    hydratePropertyState(item)
    return applyPropertySync(item)
  })
}

/**
 * Merge GET /api/favourites into search cards so hearts + status survive
 * even when dashboard-search omits private meta.
 */
export function mergeFavouritesIntoResults(results, favouriteCards) {
  const list = Array.isArray(results) ? results : []
  const favs = Array.isArray(favouriteCards) ? favouriteCards : []
  const byId = new Map()
  favs.forEach((card) => {
    const key = toKey(card?.id)
    if (!key) return
    const normalized = { ...card, isFavourite: true }
    byId.set(key, normalized)
    hydratePropertyState(normalized)
  })
  // Any id not in favourites list is not favourited (server truth for this reconcile)
  list.forEach((item) => {
    const key = toKey(item?.id)
    if (!key) return
    if (!byId.has(key)) hydratePropertyState({ id: key, isFavourite: false })
  })
  return list.map((item) => {
    const key = toKey(item?.id)
    const fav = key ? byId.get(key) : null
    if (!fav) return applyPropertySync({ ...item, isFavourite: false })
    return applyPropertySync({
      ...item,
      isFavourite: true,
      status: fav.status || item.status,
      comments: Array.isArray(fav.comments) && fav.comments.length ? fav.comments : item.comments,
    })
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
