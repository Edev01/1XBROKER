import { useState } from 'react'
import { Canvas } from './chartParts'
import { n } from './chartTheme'
import { hourOfDay } from './feedStats'

const C = 130
const INNER = 62
const LONGEST = 42
const LABELS = [['12 am', C, 14], ['6 am', 258, C + 5], ['12 pm', C, 256], ['6 pm', 2, C + 5]]
/** The colour of the sky at every hour, from midnight on. */
const SKY = [
  '#14295a', '#14295a', '#182f63', '#223a72', '#3d4f8c', '#8a6f9e', '#e59a76', '#f2bd72', '#a9cfe8', '#86bfe6', '#6db1e2', '#5fa8de',
  '#5aa5dd', '#5fa8de', '#6db1e2', '#86bfe6', '#b5cfdf', '#f2bd72', '#e08467', '#8c5f93', '#42508a', '#24396f', '#182f63', '#14295a',
]

const point = (hour, radius) => {
  const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2
  return [C + Math.cos(angle) * radius, C + Math.sin(angle) * radius].map((v) => v.toFixed(2)).join(' ')
}
const arc = (from, to, radius) => `M${point(from, radius)}A${radius} ${radius} 0 0 1 ${point(to, radius)}`

/** The day as a dial: the sky of every hour in the ring, the listings as rays around it. Point at one to read it. */
const SkyDial = ({ hours, peak, label }) => {
  const [hovered, setHovered] = useState(null)
  const shown = hours[hovered ?? peak.hour]
  return (
    <Canvas height="h-72" onPointerLeave={() => setHovered(null)}>
      {() => (
        <svg viewBox="-28 0 316 260" className="size-full">
          <circle cx={C} cy={C} r={INNER + LONGEST + 2} className="fill-none stroke-line" strokeDasharray="2 5" />
          {SKY.map((color, hour) => <path key={hour} d={arc(hour - 0.52, hour + 0.52, INNER - 8)} fill="none" stroke={color} strokeWidth="13" />)}
          {hours.map(({ hour, count }) => (
            <g key={hour} onPointerEnter={() => setHovered(hour)} onPointerDown={() => setHovered(hour)}>
              <path d={`M${point(hour, INNER - 16)}L${point(hour, INNER + LONGEST)}`} stroke="transparent" strokeWidth="16" />
              {count ? (
                <path d={`M${point(hour, INNER + 5)}L${point(hour, INNER + 6 + (count / peak.count) * (LONGEST - 6))}`} pathLength="1" className={hour === shown.hour ? 'dial-ray dial-ray-on' : 'dial-ray'} style={{ animationDelay: `${hour * 35}ms` }} />
              ) : null}
            </g>
          ))}
          <g transform={`translate(${point(hourOfDay(Date.now()), INNER - 8)})`}><circle r="6" className="dial-now-ring" /><circle r="5" className="dial-now" /></g>
          {LABELS.map(([text, x, y]) => <text key={text} x={x} y={y} textAnchor="middle" className="fill-muted text-[13px]">{text}</text>)}
          <text x={C} y={C + 3} textAnchor="middle" className="fill-ink text-2xl font-semibold">{n(shown.count)}</text>
          <text x={C} y={C + 22} textAnchor="middle" className="fill-muted text-[13px]">at {label(shown.hour)}</text>
        </svg>
      )}
    </Canvas>
  )
}

export default SkyDial
