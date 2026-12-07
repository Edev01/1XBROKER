import { memo, useMemo } from 'react'
import { Structure, Pin, Tree } from '../../components/town/Shapes'
import { heightOf } from '../../components/town/heights'
import { W, H, at, box, tile, xy } from '../../components/town/iso'
import { cn } from '../../lib/cn'
import { SERIES } from './chartTheme'
import { PLACES, SIDE } from './townLayout'

const STEP = SIDE + 1 // a neighbourhood and the road beside it
const VIEW = { x: -250, y: -62, width: 620, height: 376 }
const VIEW_BOX = `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`
const ZOOM = 2.05

/** Drawn from back to front. The order never changes, so no building is ever moved or built twice. */
const DRAW_ORDER = PLACES.map((_, k) => k).sort((a, b) => PLACES[a][0] + PLACES[a][1] - PLACES[b][0] - PLACES[b][1])
const originOf = (k) => [PLACES[k][0] * STEP, PLACES[k][1] * STEP]
const centreOf = (k) => {
  const [i, j] = originOf(k)
  return [(i - j) * W, (i + j + SIDE) * H]
}
const LOTS = Array.from({ length: SIDE * SIDE }, (_, n) => ({ i: n % SIDE, j: Math.floor(n / SIDE) })).sort((a, b) => a.i + a.j - b.i - b.j)

const FAR = [3 * STEP - 0.3, 2 * STEP - 0.3]
const SLAB = box(-0.7, FAR[0], -0.7, FAR[1], -12, 0)
const LANES = [
  [[SIDE + 0.5, -0.7], [SIDE + 0.5, FAR[1]]],
  [[STEP + SIDE + 0.5, -0.7], [STEP + SIDE + 0.5, FAR[1]]],
  [[-0.7, SIDE + 0.5], [FAR[0], SIDE + 0.5]],
].map(([a, b]) => `M${at(...a)}L${at(...b)}`).join('')

const Building = memo(({ item, area, i, j, order, hidden, dim, onPick }) => (
  <g onClick={() => onPick(area, item.id)} className={cn('town-building', hidden && 'town-hidden', dim && 'town-dim')} style={{ '--tone': SERIES[item.slot] }}>
    {/* The inner group rises once. The outer one follows the timeline. */}
    <g className="town-rise" style={{ animationDelay: `${order * 8}ms` }}>
      <path d={tile(i, j)} fill="transparent" />
      <Structure kind={item.kind ?? item.slot} i={i} j={j} tall={item.tall} />
    </g>
  </g>
))
Building.displayName = 'Building'

/** [from, to, seconds, seconds until it first leaves, colour] */
const TRIPS = [
  [[-0.4, SIDE + 0.72], [FAR[0] - 0.3, SIDE + 0.72], 12, 1.5, '#d8453b'],
  [[FAR[0] - 0.3, SIDE + 0.28], [-0.4, SIDE + 0.28], 15, 5, '#f2f7fc'],
  [[SIDE + 0.28, FAR[1] - 0.3], [SIDE + 0.28, -0.4], 10, 3.5, '#f0b429'],
  [[STEP + SIDE + 0.72, -0.4], [STEP + SIDE + 0.72, FAR[1] - 0.3], 11, 7, '#3f8fdb'],
]
const Car = ({ from, to, seconds, wait, color }) => {
  const [x0, y0] = xy(...from)
  const [x1, y1] = xy(...to)
  const side = x1 > x0 ? 1 : -1
  const slope = y1 > y0 ? 1 : -1
  return (
    <g className="town-car" style={{ '--from': `${x0}px, ${y0}px`, '--to': `${x1}px, ${y1}px`, animationDuration: `${seconds}s`, animationDelay: `${wait}s` }}>
      <g transform={`matrix(${side} ${slope * 0.5} 0 1 0 0)`}>
        <path d="M5-3L17-6V3Z" className="town-beam" />
        <rect x="-5" y="-5" width="10" height="4.5" rx="1.4" fill={color} />
        <rect x="-3" y="-7.6" width="5.6" height="3.4" rx="1.2" fill={color} />
        <rect x="-2" y="-7" width="3.6" height="2" rx="0.5" fill="#1d3b61" />
        <circle cx="-2.8" cy="-0.6" r="1.3" /><circle cx="2.8" cy="-0.6" r="1.3" />
      </g>
    </g>
  )
}

const short = (name) => (name.length > 18 ? `${name.slice(0, 17).trim()}…` : name)

/** The name board over a neighbourhood. */
const Sign = ({ k, order, name, count, onClick }) => {
  const [x, y] = centreOf(k)
  const text = short(name)
  const width = text.length * 5.2 + String(count).length * 5.4 + 22
  return (
    <g transform={`translate(${x} ${y - 62})`}>
      <g className="town-sign" style={{ animationDelay: `${700 + order * 70}ms` }} onClick={onClick}>
        <path d="M-4 8L0 13L4 8Z" />
        <rect x={-width / 2} y="-9" width={width} height="18" rx="9" />
        <text x={-width / 2 + 8} y="3.2">{text}</text>
        <text x={width / 2 - 8} y="3.2" textAnchor="end" className="town-sign-count">{count}</text>
      </g>
    </g>
  )
}

/**
 * A small town seen from above. Pointer only: the panel beside it offers the same by keyboard.
 * `districts` come from a town layout, which gives each its `place` and every item its `lot`.
 * `cutoff` hides items dated later. `type` fades every other type. `newestId` gets a beacon.
 */
const Town = ({ districts, counts, cutoff = Infinity, type, openKey, selectedId, newestId, onPick }) => {
  const open = districts.find((d) => d.key === openKey)
  const places = useMemo(() => DRAW_ORDER.map((k, n) => {
    const area = districts.find((d) => d.place === k)
    const [oi, oj] = originOf(k)
    const taken = new Map((area?.items || []).map((item) => [`${item.lot.i},${item.lot.j}`, item]))
    return {
      k,
      area,
      lots: LOTS.map(({ i, j }, m) => ({ key: `${i},${j}`, i: oi + i, j: oj + j, item: taken.get(`${i},${j}`), tree: (i * 5 + j * 3 + k * 2) % 4 < 2, order: n * 12 + m })),
    }
  }), [districts])

  let camera = 'none'
  if (open) {
    const [cx, cy] = centreOf(open.place)
    const left = VIEW.width / 2 - (cx - VIEW.x) * ZOOM
    const top = VIEW.height / 2 + 24 - (cy - 14 - VIEW.y) * ZOOM
    camera = `translate(${(left / VIEW.width) * 100}%, ${(top / VIEW.height) * 100}%) scale(${ZOOM})`
  }
  const spot = (area, id) => {
    const item = area?.items.find((one) => one.id === id)
    if (!item || item.time > cutoff) return null
    const [i, j] = originOf(area.place)
    return { item, i: i + item.lot.i, j: j + item.lot.j }
  }
  const chosen = spot(open, selectedId)
  const newest = open ? null : spot(districts.find((d) => d.items.some((item) => item.id === newestId)), newestId)

  return (
    // Moving this one element lets the graphics card do the work. The cars have a layer of their own for the same reason.
    <div className="town-camera relative" style={{ transform: camera }} aria-hidden="true">
      <svg viewBox={VIEW_BOX} className="block w-full overflow-visible">
        <path d={SLAB.left} className="town-slab-left" />
        <path d={SLAB.right} className="town-slab-right" />
        <path d={SLAB.top} className="town-road" />
        <path d={LANES} className="town-lane" />
        {places.map(({ k, area }) => (
          <path key={k} d={tile(...originOf(k), SIDE)} onClick={area ? () => onPick(area.key) : undefined} className={cn('town-land', area && 'town-land-open', area && open === area && 'town-land-active')} />
        ))}
        {chosen ? <path d={tile(chosen.i, chosen.j)} className="town-chosen" /> : null}
      </svg>
      <svg viewBox={VIEW_BOX} className="pointer-events-none absolute inset-0 w-full overflow-visible">
        {TRIPS.map(([from, to, seconds, wait, color]) => <Car key={color} {...{ from, to, seconds, wait, color }} />)}
      </svg>
      <svg viewBox={VIEW_BOX} className="town-top absolute inset-0 w-full overflow-visible">
        {places.map(({ k, area, lots }) => (
          <g key={k} className={cn('town-district', open && open !== area && 'town-away')}>
            {lots.map(({ key, i, j, item, tree, order }) => (
              <g key={key}>
                {item ? <Building key={item.id} item={item} area={area.key} i={i} j={j} order={order} hidden={item.time > cutoff} dim={type != null && type !== item.slot} onPick={onPick} />
                  : tree ? <Tree i={i} j={j} size={3.6 + ((i * 3 + j) % 3)} /> : null}
              </g>
            ))}
          </g>
        ))}
        {newest ? (
          <g transform={`translate(${at(newest.i + 0.5, newest.j + 0.5, heightOf(newest.item.kind ?? newest.item.slot, newest.item.tall) + 2)})`}>
            <circle r="3" className="town-beacon" /><circle r="3" className="town-beacon-ring" />
          </g>
        ) : null}
        {chosen ? (
          <g className="town-pin-move" style={{ transform: `translate(${xy(chosen.i + 0.5, chosen.j + 0.5, heightOf(chosen.item.kind ?? chosen.item.slot, chosen.item.tall)).map((v) => `${v}px`).join(', ')})` }}>
            <g className="town-pin-bob"><Pin /></g>
          </g>
        ) : null}
        <g className={cn('town-signs', open && 'town-signs-away')}>
          {districts.map((d, n) => <Sign key={d.key} k={d.place} order={n} name={d.name} count={counts[n]} onClick={() => onPick(d.key)} />)}
        </g>
      </svg>
    </div>
  )
}

// Keeps the drawing out of renders that only move the slider's label
export default memo(Town)
