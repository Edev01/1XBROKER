import { useState } from 'react'
import { Bubble, Canvas } from './chartParts'
import { n } from './chartTheme'

const PAD = { top: 26, right: 12, bottom: 30, left: 40 }

/** Round steps for an axis with about four of them. */
const stepFor = (max) => {
  const rough = Math.max(max, 1) / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  return Math.max(1, [1, 2, 5, 10].map((m) => m * unit).find((value) => value >= rough))
}
const ticksTo = (max, step) => Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step)

/** Windows on the front of a tower. `dir` is 1 upwards from the ground and -1 down into the water. */
const windows = (x, width, base, height, dir) => {
  if (width < 9) return ''
  const columns = width >= 22 ? 3 : 2
  const gap = width / columns
  const pane = (gap * 0.44).toFixed(1)
  let d = ''
  for (let up = 6; up + 5 <= height - 2; up += 10) {
    for (let k = 0; k < columns; k += 1) d += `M${(x + gap * (k + 0.28)).toFixed(1)} ${(dir > 0 ? base - up - 5 : base + up).toFixed(1)}h${pane}v5h-${pane}z`
  }
  return d
}

/** One tower, its floors stacked from the ground. parts: [{ value, color }]. */
const Tower = ({ x, width, base, unit, parts }) => {
  const depth = Math.min(9, width * 0.3)
  const front = width - depth
  const lean = depth * 0.55
  const filled = parts.filter((p) => p.value > 0)
  if (!filled.length) return null
  const floors = filled.map((p, i) => ({ ...p, y: base - filled.slice(0, i + 1).reduce((sum, f) => sum + f.value, 0) * unit, height: p.value * unit }))
  const { y: top, color: roof } = floors[floors.length - 1]
  return (
    <>
      {floors.map(({ color, y, height }, i) => (
        <g key={i} fill={color}>
          <rect x={x} y={y} width={front} height={height} />
          <path d={`M${x + front} ${y}l${depth} ${-lean}v${height}l${-depth} ${lean}z`} className="tower-side" />
        </g>
      ))}
      <path d={`M${x} ${top}l${depth} ${-lean}h${front}l${-depth} ${lean}z`} fill={roof} className="tower-top" />
      <path d={windows(x, front, base, base - top, 1)} className="tower-window" />
    </>
  )
}

const sum = (values) => (values || []).reduce((total, v) => total + v, 0)

/**
 * Towers along a road, one per row. With `below`, the second value stands under the waterline like a reflection.
 * rows: { key, label, title, values: [numbers] or null when the time has not come yet, lines: [{ text, color }] }.
 * `every` fixes which labels are shown. Otherwise as many as fit. A new `replay` builds the towers again.
 */
const Skyline = ({ rows, colors, below = false, every, height, replay }) => {
  const [active, setActive] = useState(null)
  const up = Math.max(1, ...rows.map((r) => (below ? r.values?.[0] || 0 : sum(r.values))))
  const down = below ? Math.max(...rows.map((r) => r.values?.[1] || 0)) : 0
  const step = stepFor(Math.max(up, down))

  return (
    <Canvas height={height} onPointerLeave={() => setActive(null)}>
      {({ width: w, height: h }) => {
        const slot = (w - PAD.left - PAD.right) / rows.length
        const tower = Math.min(44, slot * 0.66)
        const room = h - PAD.top - PAD.bottom - (below ? 24 : 0)
        const unit = room / (up + down)
        const ground = PAD.top + up * unit
        const bottom = h - PAD.bottom
        const middle = (i) => PAD.left + slot * (i + 0.5)
        const labelEvery = every || Math.ceil(58 / slot)
        const numbers = slot >= 34
        const row = rows[active]
        return (
          <>
            <svg width={w} height={h} className="block overflow-visible">
              {ticksTo(up, step).map((t) => (
                <g key={t}>
                  <path d={`M${PAD.left} ${ground - t * unit}H${w - PAD.right}`} className="stroke-line" strokeDasharray="2 5" />
                  <text x={PAD.left - 8} y={ground - t * unit + 4} textAnchor="end" className="fill-muted text-[13px]">{n(t)}</text>
                </g>
              ))}
              {below ? (
                <>
                  <rect x={PAD.left} y={ground} width={w - PAD.left - PAD.right} height={bottom - ground} rx="6" className="graph-water" />
                  {ticksTo(down, step).map((t) => <text key={t} x={PAD.left - 8} y={ground + t * unit + 4} textAnchor="end" className="fill-muted text-[13px]">{n(t)}</text>)}
                </>
              ) : null}
              {below ? (
                <g className="graph-waves">
                  {[0.2, 0.5, 0.8].map((at, k) => <path key={at} d={`M${PAD.left + 8} ${ground + (bottom - ground) * at}H${w - PAD.right - 8}`} style={{ animationDelay: `${k * -2}s` }} />)}
                </g>
              ) : null}
              {row ? <rect x={middle(active) - slot / 2} y={PAD.top - 8} width={slot} height={bottom - PAD.top + 8} rx="6" className="graph-focus" /> : null}
              <g key={replay}>
                {rows.map((r, i) => {
                  if (!r.values) return null
                  const x = middle(i) - tower / 2
                  const total = below ? r.values[0] : sum(r.values)
                  const under = below ? r.values[1] : 0
                  const wait = Math.min(i * 45, 1100)
                  return (
                    <g key={r.key} className="graph-part" style={{ opacity: row && active !== i ? 0.45 : 1 }}>
                      <g className="graph-rise" style={{ transformOrigin: `0 ${ground}px`, animationDelay: `${wait}ms` }}>
                        <Tower x={x} width={tower} base={ground} unit={unit} parts={below ? [{ value: r.values[0], color: colors[0] }] : r.values.map((value, k) => ({ value, color: colors[k] }))} />
                      </g>
                      {under ? (
                        <g className="graph-rise" style={{ transformOrigin: `0 ${ground}px`, animationDelay: `${wait + 250}ms` }}>
                          <rect x={x} y={ground} width={tower * 0.8} height={under * unit} fill={colors[1]} />
                          <path d={windows(x, tower * 0.8, ground, under * unit, -1)} className="tower-window" />
                        </g>
                      ) : null}
                      {numbers && total ? <text x={middle(i)} y={ground - total * unit - 9} textAnchor="middle" className="graph-number fill-ink text-[13px] font-medium" style={{ animationDelay: `${wait + 350}ms` }}>{n(total)}</text> : null}
                      {numbers && under ? <text x={middle(i) - tower * 0.1} y={ground + under * unit + 16} textAnchor="middle" className="graph-number fill-ink text-[13px] font-medium" style={{ animationDelay: `${wait + 600}ms` }}>{n(under)}</text> : null}
                    </g>
                  )
                })}
              </g>
              <path d={`M${PAD.left} ${ground}H${w - PAD.right}`} className="graph-ground" />
              {rows.map((r, i) => (i % labelEvery === 0 ? <text key={r.key} x={middle(i)} y={h - 8} textAnchor="middle" className={active === i ? 'fill-ink text-[13px] font-medium' : 'fill-muted text-[13px]'}>{r.label}</text> : null))}
              {rows.map((r, i) => (r.values ? <rect key={r.key} x={middle(i) - slot / 2} y="0" width={slot} height={h} fill="transparent" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} /> : null))}
            </svg>
            {row?.values ? <Bubble x={middle(active)} y={-20} width={w} lines={row.lines} title={row.title} /> : null}
          </>
        )
      }}
    </Canvas>
  )
}

export default Skyline
