export const SIDE = 5
export const LOTS = SIDE * SIDE

/** Where neighbourhoods go, the first one in front. */
export const PLACES = [[1, 1], [1, 0], [2, 0], [0, 1], [2, 1], [0, 0]]
export const DISTRICTS = PLACES.length

/** Lots of one neighbourhood from the middle outwards, so a quiet area is a small cluster. */
const LOT_ORDER = Array.from({ length: LOTS }, (_, k) => ({ i: k % SIDE, j: Math.floor(k / SIDE) }))
  .map((lot, k) => ({ ...lot, far: Math.hypot(lot.i - 2, lot.j - 2) + ((k * 7) % 11) / 40 }))
  .sort((a, b) => a.far - b.far)

/** Things already somewhere stay there. New ones take the first free spot. */
const settle = (known, keys, spots) => {
  const kept = new Map(keys.filter((key) => known.has(key)).map((key) => [key, known.get(key)]))
  const used = new Set(kept.values())
  const free = spots.filter((spot) => !used.has(spot))
  keys.forEach((key) => { if (!kept.has(key)) kept.set(key, free.shift()) })
  return kept
}

/**
 * Remembers where everything stands, so an update adds new buildings without moving the others.
 * Returns a function that gives each district its `place` and each item its `lot`.
 */
export const createLayout = () => {
  let places = new Map()
  let lots = new Map()
  const spots = PLACES.map((_, k) => k)
  return (districts) => {
    places = settle(places, districts.map((d) => d.key), spots)
    lots = new Map(districts.map((d) => [d.key, settle(lots.get(d.key) || new Map(), d.items.map((item) => item.id), LOT_ORDER)]))
    return districts.map((d) => ({ ...d, place: places.get(d.key), items: d.items.map((item) => ({ ...item, lot: lots.get(d.key).get(item.id) })) }))
  }
}
