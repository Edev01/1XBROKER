import { memo, useMemo } from 'react'
import { cn } from '../../lib/cn'
import { SERIES } from './chartTheme'
import { DISTRICTS, SIDE } from './townStats'

/** Half the width and half the height of one lot, seen from the corner. */
const W = 20
const H = 10
const STEP = SIDE + 1 // a neighbourhood and the road beside it
const VIEW = { x: -250, y: -62, width: 620, height: 376 }

const at = (i, j, z = 0) => `${((i - j) * W).toFixed(1)} ${((i + j) * H - z).toFixed(1)}`
const shape = (...points) => `M${points.map((p) => at(...p)).join('L')}Z`

/** Where each neighbourhood goes, the busiest in front. Drawn from back to front. */
const PLACES = [[1, 1], [1, 0], [2, 0], [0, 1], [2, 1], [0, 0]]
const DRAW_ORDER = PLACES.map((_, k) => k).sort((a, b) => PLACES[a][0] + PLACES[a][1] - PLACES[b][0] - PLACES[b][1])
const originOf = (k) => [PLACES[k][0] * STEP, PLACES[k][1] * STEP]
const centreOf = (k) => {
  const [i, j] = originOf(k)
  return [(i - j) * W, (i + j + SIDE) * H]
}

const box = (i0, i1, j0, j1, z0, z1) => ({
  left: shape([i0, j1, z0], [i1, j1, z0], [i1, j1, z1], [i0, j1, z1]),
  right: shape([i1, j1, z0], [i1, j0, z0], [i1, j0, z1], [i1, j1, z1]),
  top: shape([i0, j0, z1], [i1, j0, z1], [i1, j1, z1], [i0, j1, z1]),
})

/** Window panes on the two walls we can see. */
const panes = (i0, i1, j0, j1, from, to, gap, across) => {
  let d = ''
  const size = gap * 0.5
  for (let z = from; z + size <= to; z += gap) {
    for (let k = 0; k < across; k += 1) {
      const a = (k + 0.25) / across
      const b = (k + 0.75) / across
      d += shape([i0 + (i1 - i0) * a, j1, z], [i0 + (i1 - i0) * b, j1, z], [i0 + (i1 - i0) * b, j1, z + size], [i0 + (i1 - i0) * a, j1, z + size])
      d += shape([i1, j0 + (j1 - j0) * a, z], [i1, j0 + (j1 - j0) * b, z], [i1, j0 + (j1 - j0) * b, z + size], [i1, j0 + (j1 - j0) * a, z + size])
    }
  }
  return d
}

const Walls = ({ left, right, top }) => (
  <>
    <path d={left} className="town-wall-left" />
    <path d={right} className="town-wall-right" />
    {top ? <path d={top} className="town-roof" /> : null}
  </>
)

const House = ({ i, j, tall }) => {
  const [i0, i1, j0, j1] = [i + 0.14, i + 0.86, j + 0.16, j + 0.84]
  const z = 9 + tall * 10
  const ridge = z + 8
  const mid = (j0 + j1) / 2
  const { left, right } = box(i0, i1, j0, j1, 0, z)
  return (
    <>
      <Walls left={left} right={right} />
      <path d={panes(i0, i1, j0, j1, 3, z, 8, 2)} className="town-pane" />
      <path d={shape([i0, j0, z], [i1, j0, z], [i1, mid, ridge], [i0, mid, ridge])} className="town-roof-shade" />
      <path d={shape([i1, j0, z], [i1, j1, z], [i1, mid, ridge])} className="town-wall-right" />
      <path d={shape([i0 - 0.04, j1 + 0.05, z - 1], [i1 + 0.04, j1 + 0.05, z - 1], [i1 + 0.04, mid, ridge], [i0 - 0.04, mid, ridge])} className="town-roof" />
    </>
  )
}

const Plot = ({ i, j }) => {
  const [i0, i1, j0, j1] = [i + 0.1, i + 0.9, j + 0.1, j + 0.9]
  return (
    <>
      <path d={shape([i0, j0], [i1, j0], [i1, j1], [i0, j1])} className="town-plot" />
      <path d={`M${at(i + 0.5, j + 0.5)}L${at(i + 0.5, j + 0.5, 10)}`} className="town-post" />
      <path d={shape([i + 0.25, j + 0.5, 7], [i + 0.75, j + 0.5, 7], [i + 0.75, j + 0.5, 14], [i + 0.25, j + 0.5, 14])} className="town-roof" />
    </>
  )
}

const Flat = ({ i, j, tall }) => {
  const size = [i + 0.16, i + 0.84, j + 0.16, j + 0.84]
  const z = 30 + tall * 26
  return (
    <>
      <Walls {...box(...size, 0, z)} />
      <path d={panes(...size, 4, z - 2, 7, 3)} className="town-pane" />
    </>
  )
}

const Commercial = ({ i, j, tall }) => {
  const size = [i + 0.06, i + 0.94, j + 0.1, j + 0.9]
  const z = 17 + tall * 12
  const sign = box(...size, z - 6, z - 1)
  return (
    <>
      <Walls {...box(...size, 0, z)} />
      <path d={panes(...size, 2, z - 7, 9, 2)} className="town-pane" />
      <path d={sign.left} className="town-roof" />
      <path d={sign.right} className="town-roof-shade" />
    </>
  )
}

const Other = ({ i, j, tall }) => <Walls {...box(i + 0.18, i + 0.82, j + 0.18, j + 0.82, 0, 8 + tall * 8)} />

const SHAPES = [House, Plot, Flat, Commercial, Other]
/** How high the pin stands over each shape: the lowest, and what a high price adds. */
const PIN = [[19, 10], [16, 0], [32, 26], [19, 12], [10, 8]]

const Building = memo(({ item, area, i, j, order, hidden, dim, onPick }) => {
  const Shape = SHAPES[item.slot]
  return (
    <g onClick={(event) => { event.stopPropagation(); onPick(area, item.id) }} className={cn('town-building', hidden && 'town-hidden', dim && 'town-dim')} style={{ '--tone': SERIES[item.slot] }}>
      {/* The inner group rises once. The outer one follows the timeline. */}
      <g className="town-rise" style={{ animationDelay: `${200 + order * 9}ms` }}>
        <path d={shape([i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1])} fill="transparent" />
        <Shape i={i} j={j} tall={item.tall} />
      </g>
    </g>
  )
})
Building.displayName = 'Building'

const Tree = ({ i, j, size }) => {
  const [x, y] = at(i + 0.5, j + 0.5).split(' ').map(Number)
  return (
    <g>
      <ellipse cx={x} cy={y} rx={size * 0.9} ry={size * 0.4} className="town-shadow" />
      <path d={`M${x} ${y}v${-size}`} className="town-trunk" />
      <circle cx={x} cy={y - size * 1.6} r={size} className="town-tree" />
      <circle cx={x - size * 0.25} cy={y - size * 1.85} r={size * 0.6} className="town-tree-light" />
    </g>
  )
}

const FAR = [3 * STEP - 1 + 0.7, 2 * STEP - 1 + 0.7]
const SLAB = box(-0.7, FAR[0], -0.7, FAR[1], -12, 0)
const LANES = [
  [[SIDE + 0.5, -0.7], [SIDE + 0.5, FAR[1]]],
  [[STEP + SIDE + 0.5, -0.7], [STEP + SIDE + 0.5, FAR[1]]],
  [[-0.7, SIDE + 0.5], [FAR[0], SIDE + 0.5]],
].map(([a, b]) => `M${at(...a)}L${at(...b)}`).join('')

const Car = ({ from, to, className }) => {
  const [x0, y0] = at(...from).split(' ').map(Number)
  const [x1, y1] = at(...to).split(' ').map(Number)
  return <ellipse cx="0" cy="-2" rx="3.4" ry="2.2" className={cn('town-car', className)} style={{ '--from': `${x0}px, ${y0}px`, '--to': `${x1}px, ${y1}px` }} />
}

const short = (name) => (name.length > 18 ? `${name.slice(0, 17).trim()}…` : name)

/** The name board over a neighbourhood. */
const Sign = ({ k, name, count, onClick }) => {
  const [x, y] = centreOf(k)
  const text = short(name)
  const width = text.length * 5.2 + String(count).length * 5.4 + 22
  return (
    <g transform={`translate(${x} ${y - 62})`} className="town-sign" onClick={onClick}>
      <path d="M-4 8L0 13L4 8Z" />
      <rect x={-width / 2} y="-9" width={width} height="18" rx="9" />
      <text x={-width / 2 + 8} y="3.2">{text}</text>
      <text x={width / 2 - 8} y="3.2" textAnchor="end" className="town-sign-count">{count}</text>
    </g>
  )
}

/**
 * A small town seen from above. Pointer only: the panel beside it offers the same by keyboard.
 * `cutoff` hides listings posted later. `type` fades every other type.
 */
const Town = ({ districts, counts, cutoff, type, openKey, selectedId, onPick }) => {
  const open = districts.findIndex((d) => d.key === openKey)
  const places = useMemo(() => DRAW_ORDER.map((k) => {
    const area = districts[k]
    const [oi, oj] = originOf(k)
    const taken = new Map((area?.items || []).map((item) => [`${item.lot.i},${item.lot.j}`, item]))
    const lots = Array.from({ length: SIDE * SIDE }, (_, n) => ({ i: n % SIDE, j: Math.floor(n / SIDE) }))
      .sort((a, b) => a.i + a.j - b.i - b.j)
      .map(({ i, j }, n) => ({ key: `${i},${j}`, i: oi + i, j: oj + j, item: taken.get(`${i},${j}`), tree: (i * 5 + j * 3 + k * 2) % 4 < 2, order: k * 12 + n }))
    return { k, area, lots, ground: shape([oi, oj], [oi + SIDE, oj], [oi + SIDE, oj + SIDE], [oi, oj + SIDE]) }
  }), [districts])

  const [cx, cy] = open < 0 ? [0, 0] : centreOf(open)
  const zoom = 2.05
  const camera = open < 0 ? 'translate(0px, 0px) scale(1)'
    : `translate(${VIEW.x + VIEW.width / 2 - cx * zoom}px, ${VIEW.y + VIEW.height / 2 + 24 - (cy - 14) * zoom}px) scale(${zoom})`
  const chosen = open < 0 ? null : districts[open].items.find((item) => item.id === selectedId)
  const chosenAt = chosen ? [originOf(open)[0] + chosen.lot.i, originOf(open)[1] + chosen.lot.j] : null

  return (
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} className="block w-full overflow-visible" aria-hidden="true">
      <g className="town-camera" style={{ transform: camera }}>
        <path d={SLAB.left} className="town-slab-left" />
        <path d={SLAB.right} className="town-slab-right" />
        <path d={SLAB.top} className="town-road" />
        <path d={LANES} className="town-lane" />
        {places.map(({ k, area, ground }) => (
          <path key={k} d={ground} onClick={area ? () => onPick(area.key) : undefined} className={cn('town-land', area && 'town-land-open', open === k && 'town-land-active')} />
        ))}
        <Car from={[-0.4, SIDE + 0.7]} to={[FAR[0] - 0.3, SIDE + 0.7]} />
        <Car from={[SIDE + 0.3, FAR[1] - 0.3]} to={[SIDE + 0.3, -0.4]} className="town-car-late" />
        {chosenAt ? <path d={shape(chosenAt, [chosenAt[0] + 1, chosenAt[1]], [chosenAt[0] + 1, chosenAt[1] + 1], [chosenAt[0], chosenAt[1] + 1])} className="town-chosen" /> : null}
        {places.map(({ k, area, lots }) => (
          <g key={area?.key || k} className={cn('town-district', open >= 0 && open !== k && 'town-away')}>
            {lots.map(({ key, i, j, item, tree, order }) => (item ? (
              <Building key={item.id} item={item} area={area.key} i={i} j={j} order={order} hidden={item.time > cutoff} dim={type != null && type !== item.slot} onPick={onPick} />
            ) : tree ? <Tree key={key} i={i} j={j} size={3.6 + ((i * 3 + j) % 3)} /> : null))}
          </g>
        ))}
        {chosenAt ? (
          // The pin from the logo marks the chosen listing
          <g transform={`translate(${at(chosenAt[0] + 0.5, chosenAt[1] + 0.5, PIN[chosen.slot][0] + PIN[chosen.slot][1] * chosen.tall)})`}>
            <path className="town-pin" fillRule="evenodd" d="M0 0C-3-5-6.5-8-6.5-12.3a6.5 6.5 0 1 1 13 0C6.5-8 3-5 0 0ZM0-9.7a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z" />
          </g>
        ) : null}
        {open < 0 ? districts.slice(0, DISTRICTS).map((d, k) => <Sign key={d.key} k={k} name={d.name} count={counts[k]} onClick={() => onPick(d.key)} />) : null}
      </g>
    </svg>
  )
}

export default Town
