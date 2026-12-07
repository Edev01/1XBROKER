import { useState } from 'react'
import { Structure } from '../../components/town/Shapes'
import { box, tile } from '../../components/town/iso'
import { cn } from '../../lib/cn'
import { Canvas, EmptyGraph } from './chartParts'
import { SERIES, n } from './chartTheme'

const SIZE = 10
const SLAB = box(-0.4, SIZE + 0.4, -0.4, SIZE + 0.4, -14, 0)
/** From the far corner to the near one. */
const LOTS = Array.from({ length: SIZE * SIZE }, (_, k) => ({ i: k % SIZE, j: Math.floor(k / SIZE) })).sort((a, b) => a.i + a.j - b.i - b.j || a.i - b.i)
/** Towers at the back and open plots in front, so nothing is hidden. */
const BACK_TO_FRONT = [2, 3, 0, 4, 1]

/** Whole percentages that add up to 100. */
const shares = (parts, total) => {
  const exact = parts.map((p) => (p.count / total) * 100)
  const whole = exact.map(Math.floor)
  const left = 100 - whole.reduce((sum, v) => sum + v, 0)
  exact.map((v, i) => [v - whole[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => { whole[i] += 1 })
  return whole
}

/**
 * Shares of a whole as a piece of land with 100 lots. Parts: { name, slot, count }, where `slot` fixes the colour.
 * `kinds` builds each part in the shape of its property type. Otherwise every lot is a house.
 */
const LandPlan = ({ parts, unit, kinds = false, emptyText }) => {
  const [active, setActive] = useState(null)
  const total = parts.reduce((sum, p) => sum + p.count, 0)
  if (!total) return <EmptyGraph>{emptyText}</EmptyGraph>
  const percent = shares(parts, total)
  const built = parts.map((p, i) => ({ slot: p.slot, lots: percent[i] }))
    .sort((a, b) => BACK_TO_FRONT.indexOf(a.slot) - BACK_TO_FRONT.indexOf(b.slot))
    .flatMap(({ slot, lots }) => Array(lots).fill(slot))
  return (
    <>
      <Canvas height="h-52" onPointerLeave={() => setActive(null)}>
        {() => (
          <svg viewBox="-212 -44 424 268" className="size-full">
            <path d={SLAB.left} className="town-slab-left" />
            <path d={SLAB.right} className="town-slab-right" />
            <path d={SLAB.top} className="town-road" />
            <path d={tile(0, 0, SIZE)} className="town-land" />
            {LOTS.map(({ i, j }, k) => (
              <g key={k} onPointerEnter={() => setActive(built[k])} className={cn('graph-part', active != null && active !== built[k] && 'town-dim')} style={{ '--tone': SERIES[built[k]] }}>
                <g className="town-rise" style={{ animationDelay: `${(i + j) * 45}ms` }}>
                  <path d={tile(i, j)} fill="transparent" />
                  <Structure kind={kinds ? built[k] : 0} i={i} j={j} tall={((i * 3 + j * 5) % 7) / 14} />
                </g>
              </g>
            ))}
          </svg>
        )}
      </Canvas>
      <ul className="mt-4 text-sm">
        {parts.map((p, i) => (
          <li key={p.name} onPointerEnter={() => setActive(p.slot)} onPointerLeave={() => setActive(null)} className={cn('-mx-2 flex items-center gap-2 rounded-md px-2 py-1 transition-colors', active === p.slot && 'bg-sunken')}>
            <span className="size-3 rounded-sm" style={{ background: SERIES[p.slot] }} aria-hidden="true" />
            <span className="flex-1">{p.name}</span>
            <span className="tabular-nums text-muted">{n(p.count)}<span className="sr-only"> {unit[p.count === 1 ? 0 : 1]}</span></span>
            <span className="w-10 text-right font-semibold tabular-nums">{percent[i] || '<1'}%</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export default LandPlan
