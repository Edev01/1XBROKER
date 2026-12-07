import { useState } from 'react'
import { Bubble, Canvas } from './chartParts'
import { counted, n } from './chartTheme'

const ROOF = 15
const TOP = 26
const BOTTOM = 30

/** A street seen from the front. Every house is one row, and its wall is as high as the count. rows: { name, short, count }. */
const PriceStreet = ({ rows, unit: words }) => {
  const [active, setActive] = useState(null)
  const most = Math.max(...rows.map((r) => r.count))
  return (
    <Canvas height="h-72" onPointerLeave={() => setActive(null)}>
      {({ width, height }) => {
        const slot = width / rows.length
        const house = Math.min(50, slot * 0.76)
        const ground = height - BOTTOM
        const unit = (ground - TOP - ROOF) / most
        const x = (i) => slot * (i + 0.5)
        return (
          <>
            <svg width={width} height={height} className="block overflow-visible">
              {rows.map((r, i) => {
                const wall = r.count * unit
                const left = x(i) - house / 2
                const top = ground - wall
                const pane = house * 0.24
                let glass = ''
                for (let y = top + 7; y + 8 < ground - 18; y += 15) glass += `M${left + house * 0.16} ${y}h${pane}v8h${-pane}zM${left + house * 0.6} ${y}h${pane}v8h${-pane}z`
                return (
                  <g key={r.name} className="graph-part" style={{ opacity: active != null && active !== i ? 0.45 : 1 }} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                    <rect x={x(i) - slot / 2} y="0" width={slot} height={height} fill="transparent" />
                    {r.count ? (
                      <>
                        <g className="graph-rise" style={{ transformOrigin: `0 ${ground}px`, animationDelay: `${i * 90}ms` }}>
                          <rect x={left} y={top} width={house} height={wall} fill="var(--color-series-1)" />
                          <path d={glass} className="tower-window" />
                          {wall > 18 ? <path d={`M${x(i) - 5} ${ground}v-13h10v13z`} className="street-door" /> : null}
                          <path d={`M${left - 4} ${top}L${x(i)} ${top - ROOF}L${left + house + 4} ${top}Z`} className="street-roof" />
                        </g>
                        <text x={x(i)} y={top - ROOF - 7} textAnchor="middle" className="graph-number fill-ink text-[13px] font-semibold" style={{ animationDelay: `${i * 90 + 380}ms` }}>{n(r.count)}</text>
                      </>
                    ) : (
                      <>
                        <path d={`M${left} ${ground - 1}v-9h${house}v9`} className="fill-none stroke-line-strong" strokeDasharray="3 3" />
                        <text x={x(i)} y={ground - 17} textAnchor="middle" className="fill-muted text-[13px]">0</text>
                      </>
                    )}
                    <text x={x(i)} y={height - 9} textAnchor="middle" className={active === i ? 'fill-ink text-[13px] font-medium' : 'fill-muted text-[13px]'}>{r.short}</text>
                  </g>
                )
              })}
              <path d={`M0 ${ground}H${width}`} className="graph-ground" />
            </svg>
            {active != null ? <Bubble x={x(active)} y={-20} width={width} lines={[{ text: counted(rows[active].count, words) }]} title={rows[active].name} /> : null}
          </>
        )
      }}
    </Canvas>
  )
}

export default PriceStreet
