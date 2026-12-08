import { hourLabel, isPricedSale } from './blockView'

/**
 * Where every block stands in each chapter. One unit is one block, y is up and the ground is y = 0.
 * A formation is { p: positions, yaw, box: what the camera must fit, labels }.
 */
export const DISPLAY_FONT = '"Archivo Variable"'

const n = (value) => value.toLocaleString('en-US')

/** The same listing always gets the same "random" number, so nothing jumps between visits. */
export const noise = (i, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const create = (count) => {
  const p = new Float32Array(count * 3)
  const yaw = new Float32Array(count)
  const min = [Infinity, 0, Infinity]
  const max = [-Infinity, 1, -Infinity]
  return {
    p, yaw, labels: [], box: { min, max },
    /** y counts floors from the ground. */
    put(i, x, y, z, angle = 0) {
      p[i * 3] = x
      p[i * 3 + 1] = y + 0.5
      p[i * 3 + 2] = z
      yaw[i] = angle
      min[0] = Math.min(min[0], x - 0.5); max[0] = Math.max(max[0], x + 0.5)
      max[1] = Math.max(max[1], y + 1)
      min[2] = Math.min(min[2], z - 0.5); max[2] = Math.max(max[2], z + 0.5)
    },
  }
}

const indexes = (blocks, test = () => true) => blocks.map((_, i) => i).filter((i) => test(blocks[i]))
/** Colours stay together, so every shape also shows its mix of types. */
const byType = (blocks) => (a, b) => blocks[a].slot - blocks[b].slot || a - b

/** Blocks that are not part of the story: a low field behind it. */
const field = (f, ids, width, front, layers = 1) => {
  const columns = Math.max(4, Math.floor(width / 1.25))
  ids.forEach((id, k) => {
    const cell = Math.floor(k / layers)
    f.put(id, ((cell % columns) - (columns - 1) / 2) * 1.25, k % layers, front - Math.floor(cell / columns) * 1.25)
  })
}

/* ---------- The total, spelled with the listings themselves ---------- */

const SMALL_DIGITS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '+': '000010111010000',
}

const smallCells = (text) => [...text.replace(/,/g, '')].flatMap((char, c) => (
  [...(SMALL_DIGITS[char] || '')].flatMap((bit, k) => (bit === '1' ? [{ x: c * 4 + (k % 3), y: 4 - Math.floor(k / 3) }] : []))
))

/** Draws the text and reads it back as a grid of cells, `rows` high. */
const drawnCells = (ctx, text, rows) => {
  const fine = 6
  const size = (rows * fine) / 0.7
  ctx.canvas.width = Math.ceil(size * text.length * 0.9)
  ctx.canvas.height = Math.ceil(rows * fine * 1.1)
  ctx.font = `800 ${size}px ${DISPLAY_FONT}, sans-serif`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, fine, rows * fine)
  const { width, height } = ctx.canvas
  const { data } = ctx.getImageData(0, 0, width, height)
  const cells = []
  // Nothing below the line, or the digits would hover above the tail of a comma
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x * fine + fine <= width; x += 1) {
      let ink = 0
      for (let k = 0; k < fine * fine; k += 1) ink += data[((y * fine + Math.floor(k / fine)) * width + x * fine + (k % fine)) * 4 + 3]
      if (ink > fine * fine * 128) cells.push({ x, y: rows - 1 - y })
    }
  }
  return cells
}

const total = (blocks, suffix) => {
  const f = create(blocks.length)
  const count = blocks.length
  const text = `${n(count)}${suffix}`
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const largest = (budget) => {
    let best = null
    for (let rows = 9; rows <= 34; rows += 1) {
      const cells = drawnCells(ctx, text, rows)
      if (cells.length > budget) break
      best = { cells, rows }
    }
    return best
  }
  const deep = largest(count / 2)
  const layers = deep?.rows >= 14 ? Math.max(2, Math.floor(count / deep.cells.length)) : 1
  let cells = (layers > 1 ? deep : largest(count))?.cells || smallCells(text)
  f.spelled = cells.length > 0 && cells.length <= count
  if (!f.spelled) cells = Array.from({ length: count }, (_, k) => ({ x: (k % 8) * 1.5, y: 0 }))

  const left = Math.min(...cells.map((c) => c.x))
  const middle = (left + Math.max(...cells.map((c) => c.x))) / 2
  const spots = cells.flatMap((c) => Array.from({ length: layers }, (_, z) => ({ x: c.x - middle, y: c.y, z: (layers - 1) / 2 - z })))
    .sort((a, b) => a.x - b.x || a.y - b.y).slice(0, count)
  const ids = indexes(blocks).sort(byType(blocks))
  const spare = count - spots.length
  const loose = new Set(Array.from({ length: spare }, (_, k) => ids[Math.floor(((k + 0.5) * count) / spare)]))
  ids.filter((id) => !loose.has(id)).forEach((id, k) => f.put(id, spots[k].x, spots[k].y, spots[k].z))
  const box = { min: [...f.box.min], max: [...f.box.max] }
  // The ones left over lie around the number and don't decide how far away the camera stands
  const reach = (box.max[0] - box.min[0]) / 2 + 2
  ;[...loose].forEach((id, k) => f.put(id, (noise(k, 1) * 2 - 1) * reach, 0, layers / 2 + 2 + noise(k, 2) * 9, noise(k, 3) * 3))
  f.box = box
  return f
}

/* ---------- Areas as towers ---------- */

const TOWERS = 7

const areas = ({ blocks, areas: list }) => {
  const f = create(blocks.length)
  const top = list.slice(0, TOWERS)
  const side = Math.max(1, Math.ceil(Math.sqrt((top[0]?.count || 1) / 34)))
  const step = side * 1.5 + 2
  top.forEach((area, rank) => {
    // Tallest in the middle, the others step back on both sides
    const place = Math.ceil(rank / 2) * (rank % 2 ? 1 : -1)
    const x0 = place * step
    const z0 = -Math.abs(place) * step * 0.35
    indexes(blocks, (b) => b.areaKey === area.key).sort(byType(blocks)).forEach((id, k) => {
      const floor = Math.floor(k / (side * side))
      f.put(id, x0 + (k % side) - (side - 1) / 2, floor, z0 + (Math.floor(k / side) % side) - (side - 1) / 2)
    })
    f.labels.push({
      key: area.key, title: area.name, text: n(area.count), at: [x0, Math.ceil(area.count / (side * side)) + 0.9, z0],
      filters: { location: area.name, ...(area.city ? { city: area.city } : {}) },
    })
  })
  const shown = new Set(top.map((a) => a.key))
  const rest = indexes(blocks, (b) => !shown.has(b.areaKey))
  const back = -Math.ceil((top.length - 1) / 2) * step * 0.35 - side - 2
  field(f, rest, Math.max(top.length, 3) * step, back, Math.max(1, Math.round(rest.length / 450)))
  return f
}

/* ---------- A clock with 24 hours ---------- */

const clock = ({ blocks, hours, peakHour }) => {
  const f = create(blocks.length)
  const side = Math.max(1, Math.ceil(Math.sqrt(hours[peakHour] / 20)))
  const inner = Math.max(4, (24 * (side + 0.7)) / (2 * Math.PI))
  hours.forEach((_, hour) => {
    const angle = ((hour + 0.5) / 24) * 2 * Math.PI
    indexes(blocks, (b) => b.hour === hour).sort(byType(blocks)).forEach((id, k) => {
      const across = (k % side) - (side - 1) / 2
      const out = inner + (Math.floor(k / side) % side)
      f.put(id, Math.sin(angle) * out + Math.cos(angle) * across, Math.floor(k / (side * side)), -Math.cos(angle) * out + Math.sin(angle) * across, -angle)
    })
  })
  const ring = (hour, radius, y) => {
    const angle = (hour / 24) * 2 * Math.PI
    return [Math.sin(angle) * radius, y, -Math.cos(angle) * radius]
  }
  const outer = inner + side
  f.labels = [
    { key: 'peak', title: `${hourLabel(peakHour)} to ${hourLabel((peakHour + 1) % 24)}`, text: n(hours[peakHour]), at: ring(peakHour + 0.5, inner + side / 2, Math.ceil(hours[peakHour] / (side * side)) + 0.9) },
    ...[0, 6, 12, 18].map((hour) => ({ key: hour, small: true, title: hour === 0 ? 'Midnight' : hour === 12 ? 'Noon' : hourLabel(hour), at: ring(hour, inner * 0.6, 0.1) })),
  ]
  f.box.min[0] = Math.min(f.box.min[0], -outer); f.box.max[0] = Math.max(f.box.max[0], outer)
  f.box.min[2] = Math.min(f.box.min[2], -outer); f.box.max[2] = Math.max(f.box.max[2], outer)
  f.hand = inner * 0.42
  return f
}

/* ---------- Prices as a mountain ---------- */

const MARKS = [1e6, 2.5e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9]

const prices = ({ blocks, medianPrice }, priceText) => {
  const f = create(blocks.length)
  const sale = indexes(blocks, isPricedSale)
  const rest = indexes(blocks, (b) => !isPricedSale(b))
  if (!sale.length) {
    field(f, rest, Math.sqrt(rest.length) * 1.8, 0)
    return f
  }
  const sorted = sale.map((i) => Math.log10(blocks[i].price)).sort((a, b) => a - b)
  // A few wrong prices must not flatten everything else. They stand in the first and last column.
  const low = sorted[Math.floor(sorted.length * 0.02)]
  const high = Math.max(low + 0.4, sorted[Math.ceil(sorted.length * 0.98) - 1])
  const bins = Math.max(9, Math.min(31, Math.round(Math.sqrt(sale.length) * 1.5)))
  const place = (price) => Math.max(0, Math.min(1, (Math.log10(price) - low) / (high - low)))
  const columns = Array.from({ length: bins }, () => [])
  sale.forEach((i) => columns[Math.round(place(blocks[i].price) * (bins - 1))].push(i))
  const depth = Math.max(2, Math.ceil(Math.max(...columns.map((c) => c.length)) / 18))
  const xOf = (share) => share * (bins - 1) - (bins - 1) / 2
  columns.forEach((ids, c) => ids.sort(byType(blocks)).forEach((id, k) => f.put(id, xOf(c / (bins - 1)), Math.floor(k / depth), (depth - 1) / 2 - (k % depth))))
  const middle = Math.round(place(medianPrice) * (bins - 1))
  const peak = Math.max(...columns.slice(Math.max(0, middle - 2), middle + 3).map((c) => c.length))
  f.labels = [
    { key: 'middle', title: priceText(medianPrice), text: 'Half cost less', at: [xOf(middle / (bins - 1)), Math.ceil(peak / depth) + 0.9, 0] },
    ...MARKS.filter((m) => Math.log10(m) >= low && Math.log10(m) <= high)
      .map((m) => ({ key: m, small: true, title: priceText(m), at: [xOf(place(m)), 0, depth / 2 + 2] })),
  ]
  f.box.max[2] += 2
  field(f, rest, bins, -depth / 2 - 2.5, Math.max(1, Math.round(rest.length / 400)))
  return f
}

/* ---------- Types as the things they are ---------- */

/** Only the outside of a solid, so few blocks make something big. */
const shell = (w, h, d, inside) => {
  const cells = []
  for (let y = 0; y < h; y += 1) for (let z = 0; z < d; z += 1) for (let x = 0; x < w; x += 1) {
    const hidden = inside(x, y, z) && inside(x - 1, y, z) && inside(x + 1, y, z) && inside(x, y, z - 1) && inside(x, y, z + 1) && inside(x, y + 1, z)
    if (inside(x, y, z) && !hidden) cells.push({ x: x - (w - 1) / 2, y, z: z - (d - 1) / 2, gx: x, gz: z })
  }
  return cells
}
const within = (w, h, d) => (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d

const house = (k) => {
  const w = k * 2 + 3
  const d = k * 2 + 1
  const walls = k + 1
  const middle = (w - 1) / 2
  const inside = (x, y, z) => z >= 0 && z < d && y >= 0 && x >= 0 && x < w && (y < walls || Math.abs(x - middle) <= middle - (y - walls))
  const door = Math.max(0, Math.floor(k / 4))
  return shell(w, walls + Math.ceil(w / 2), d, inside).filter((c) => !(c.gz === d - 1 && c.y < walls - 1 && Math.abs(c.x) <= door))
}
const plot = (k) => {
  const w = k + 3
  const cells = []
  for (let z = 0; z < w; z += 1) for (let x = 0; x < w; x += 1) {
    const edge = x === 0 || z === 0 || x === w - 1 || z === w - 1
    const height = edge && (x % (w - 1) === 0) && (z % (w - 1) === 0) ? 3 : 1
    for (let y = 0; y < height; y += 1) cells.push({ x: x - (w - 1) / 2, y, z: z - (w - 1) / 2 })
  }
  return cells
}
const tower = (k) => {
  const w = k * 2 + 1
  const h = k * 5 + 1
  return shell(w, h, w, within(w, h, w)).filter((c) => c.y === h - 1 || c.y % 2 === 0 || (c.gx % 2 === 0 && c.gz % 2 === 0))
}
const shop = (k) => {
  const w = k * 2 + 3
  const d = k + 2
  const h = k + 2
  const front = (d - 1) / 2
  const open = shell(w, h, d, within(w, h, d)).filter((c) => !(c.gz === d - 1 && c.y < h - 2 && c.gx > 0 && c.gx < w - 1))
  const awning = Array.from({ length: w }, (_, x) => ({ x: x - (w - 1) / 2, y: h - 2, z: front + 1 }))
  const sign = Array.from({ length: Math.max(1, w - 4) }, (_, x) => ({ x: x - (Math.max(1, w - 4) - 1) / 2, y: h, z: front }))
  return [...open, ...awning, ...sign]
}
const MODELS = [house, plot, tower, shop]

const extent = (cells, axis) => cells.reduce(([a, b], c) => [Math.min(a, c[axis]), Math.max(b, c[axis])], [0, 0])

const types = ({ blocks, types: list }) => {
  const f = create(blocks.length)
  const built = list.map((type) => {
    const ids = indexes(blocks, (b) => b.slot === type.slot)
    let cells = []
    for (let k = 1; MODELS[type.slot]; k += 1) {
      const next = MODELS[type.slot](k)
      if (next.length > ids.length) break
      cells = next
    }
    // What is left over waits beside the building, stacked like delivered bricks
    const spare = ids.length - cells.length
    const front = cells.length ? extent(cells, 'z')[1] + 2.5 : 0
    const wide = Math.max(3, Math.ceil(Math.sqrt(spare / 2)))
    const stack = Array.from({ length: spare }, (_, k) => ({ x: ((Math.floor(k / 2) % wide) - (wide - 1) / 2) * 1.15, y: k % 2, z: front + Math.floor(k / 2 / wide) * 1.15 }))
    const all = [...cells, ...stack]
    return { type, ids, all, top: extent(all, 'y')[1], x: extent(all, 'x'), z: extent(all, 'z') }
  })
  // Two rows with the taller things at the back
  const order = [...built].sort((a, b) => b.top - a.top)
  const back = order.slice(0, Math.ceil(order.length / 2))
  const front = order.slice(Math.ceil(order.length / 2))
  let z = 0
  for (const row of [back, front]) {
    const width = row.reduce((sum, b) => sum + b.x[1] - b.x[0] + 1, 0) + (row.length - 1) * 4
    let x = -width / 2
    if (row === front) z += Math.max(0, ...back.map((b) => b.z[1])) + Math.max(0, ...front.map((b) => -b.z[0])) + 5
    for (const { type, ids, all, top, x: [x1, x2] } of row) {
      const centre = x - x1 + 0.5
      ids.forEach((id, k) => f.put(id, centre + all[k].x, all[k].y, z + all[k].z))
      f.labels.push({
        key: type.many, title: type.many, text: n(type.count), at: [centre, top + 2, z],
        ...(type.filter ? { filters: { propertyType: type.filter } } : {}),
      })
      x += x2 - x1 + 5
    }
  }
  return f
}

/* ---------- Night: a calm sea of listings ---------- */

const sea = ({ blocks }) => {
  const f = create(blocks.length)
  const columns = Math.max(6, Math.ceil(Math.sqrt(blocks.length * 1.5)))
  blocks.forEach((_, i) => f.put(i, ((i % columns) - (columns - 1) / 2) * 1.7, 0, -Math.floor(i / columns) * 1.7))
  return f
}

export const buildFormations = (view, suffix, priceText) => [
  total(view.blocks, suffix), areas(view), clock(view), prices(view, priceText), types(view), sea(view),
]
