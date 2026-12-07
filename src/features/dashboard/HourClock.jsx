import { useState } from 'react'

const CENTER = 120
const INNER = 50
const LONGEST = 44
const LABELS = [['12 am', 120, 14], ['6 am', 238, 125], ['12 pm', 120, 237], ['6 pm', 2, 125]]

const point = (hour, radius) => {
  const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2
  return [CENTER + Math.cos(angle) * radius, CENTER + Math.sin(angle) * radius]
}

/** The 24 hours of a day as a clock. The longest bar is the busiest hour. Point at one to read it. */
const HourClock = ({ hours, peak, label }) => {
  const [hovered, setHovered] = useState(null)
  const shown = hours[hovered ?? peak.hour]
  return (
    <svg viewBox="-24 0 288 244" className="mx-auto h-64 w-full" aria-hidden="true" onMouseLeave={() => setHovered(null)}>
      <circle cx={CENTER} cy={CENTER} r={INNER + LONGEST} className="fill-none stroke-line" />
      <circle cx={CENTER} cy={CENTER} r={INNER + LONGEST / 2} className="fill-none stroke-line" strokeDasharray="2 5" />
      {hours.map(({ hour, count }) => {
        const [x1, y1] = point(hour, INNER)
        const [x2, y2] = point(hour, INNER + 2 + (count / peak.count) * (LONGEST - 2))
        const [endX, endY] = point(hour, INNER + LONGEST)
        return (
          <g key={hour} onMouseEnter={() => setHovered(hour)}>
            <line x1={x1} y1={y1} x2={endX} y2={endY} stroke="transparent" strokeWidth="16" />
            {count ? (
              <line x1={x1} y1={y1} x2={x2} y2={y2} pathLength="1" className="clock-bar" strokeWidth="6" strokeLinecap="round" strokeOpacity={hour === shown.hour ? 1 : 0.55} style={{ animationDelay: `${hour * 25}ms` }} />
            ) : null}
          </g>
        )
      })}
      {LABELS.map(([text, x, y]) => <text key={text} x={x} y={y} textAnchor="middle" className="fill-muted text-[13px]">{text}</text>)}
      <text x={CENTER} y={CENTER + 1} textAnchor="middle" className="fill-ink text-2xl font-semibold">{shown.count.toLocaleString('en-US')}</text>
      <text x={CENTER} y={CENTER + 20} textAnchor="middle" className="fill-muted text-[13px]">at {label(shown.hour)}</text>
    </svg>
  )
}

export default HourClock
