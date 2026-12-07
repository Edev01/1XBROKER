import { useMemo } from 'react'

const WIDTH = 1000
const HEIGHT = 250
const PANE = { width: 7, height: 9 }

/** Low houses on the left, where the text is, rising to towers on the right. [width, height] each. */
const BLOCKS = [
  [46, 44], [38, 62], [52, 50], [40, 74], [48, 58], [36, 82], [54, 66], [42, 92], [50, 78], [38, 108], [46, 90],
  [40, 138], [52, 112], [44, 168], [50, 132], [42, 204], [54, 156], [40, 186], [48, 226], [44, 148], [52, 176],
]

const { buildings, panes } = (() => {
  const total = BLOCKS.reduce((sum, [width]) => sum + width, 0)
  const gap = (WIDTH - total) / (BLOCKS.length - 1)
  let x = 0
  const list = []
  const windows = []
  BLOCKS.forEach(([width, height]) => {
    list.push({ x, width, height })
    const columns = Math.floor((width - 6) / 13)
    const rows = Math.floor((height - 14) / 16)
    const side = (width - columns * PANE.width) / (columns + 1)
    for (let i = 0; i < columns * rows; i += 1) {
      windows.push({ x: x + side + (i % columns) * (PANE.width + side), y: HEIGHT - height + 10 + Math.floor(i / columns) * 16 })
    }
    x += width + gap
  })
  return { buildings: list, panes: windows }
})()

/** Every window once, in an order that looks random but never changes. */
const ORDER = panes.map((_, i) => i).sort((a, b) => ((a * 7919) % 1009) - ((b * 7919) % 1009) || a - b)
const DARK_PANES = panes.map(({ x, y }) => `M${x.toFixed(1)} ${y}h${PANE.width}v${PANE.height}h-${PANE.width}z`).join('')
const STARS = [[480, 14], [530, 62], [590, 34], [640, 78], [705, 46], [745, -6], [800, 20], [905, -14], [955, 34]]
const TALLEST = buildings.reduce((best, b) => (b.height > best.height ? b : best))

/** A night city in which the lit windows are the new listings. The words beside it give the number. */
const CityNight = ({ count = 0, period, unit = ['a new listing', 'new listings'] }) => {
  // With very many listings one window stands for several, so the city still shows the difference
  const each = Math.max(1, Math.ceil(count / panes.length))
  const lit = useMemo(() => ORDER.slice(0, Math.ceil(count / each)), [count, each])
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {count ? (
        <p className="absolute right-8 top-7 hidden text-xs text-brand-200 xl:block">
          {each === 1 ? `Each lit window is ${unit[0]}` : `Each lit window is about ${each.toLocaleString('en-US')} ${unit[1]}`}
        </p>
      ) : null}
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="absolute bottom-0 right-0 w-full min-w-[640px] max-w-[1500px] overflow-visible">
        {STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} className="city-star" style={{ animationDelay: `${i * 430}ms` }} />)}
        <g className="city-moon">
          <circle cx="690" cy="26" r="30" className="city-halo" />
          <path d="M694 12a15 15 0 1 0 10 25 13 13 0 0 1-10-25Z" />
        </g>
        <path d="M470 -10l46 16" className="city-comet" />
        {buildings.map((b) => <rect key={b.x} x={b.x} y={HEIGHT - b.height} width={b.width} height={b.height + 4} rx="3" className="city-building" />)}
        <path d={DARK_PANES} className="city-pane" />
        <g key={period}>
          {lit.map((index, i) => (
            <rect
              key={index}
              x={panes[index].x}
              y={panes[index].y}
              {...PANE}
              rx="1"
              className={i % 9 === 4 ? 'city-lit city-flicker' : 'city-lit'}
              style={{ '--lit': `${200 + Math.round((i / lit.length) * 1400)}ms`, '--wait': `${3 + (i % 7)}s` }}
            />
          ))}
        </g>
        {/* The pin from the logo, as a beacon on the tallest tower */}
        <g transform={`translate(${TALLEST.x + TALLEST.width / 2} ${HEIGHT - TALLEST.height - 4})`}>
          <ellipse rx="12" ry="3.5" className="city-ring" />
          <path className="city-pin" fillRule="evenodd" d="M0 0C-4-7-9-11-9-17a9 9 0 1 1 18 0C9-11 4-7 0 0ZM0-13.4a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z" />
        </g>
      </svg>
    </div>
  )
}

export default CityNight
