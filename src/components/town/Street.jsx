import { useId } from 'react'
import Scene from './Scene'

const WIDTH = 200
const GROUND = 70
/** Room at both ends, so a sign is never cut off */
const EDGE = 8
const MOST = 10

/** At most ten buildings. Longer series are added up in equal groups, counted back from the newest. */
const groupsOf = (values) => {
  const size = Math.ceil(values.length / MOST)
  const groups = []
  for (let end = values.length; end > 0; end -= size) groups.unshift(values.slice(Math.max(0, end - size), end).reduce((sum, v) => sum + v, 0))
  return groups
}

const Building = ({ x, width, height, fill }) => {
  const depth = Math.min(5, width * 0.3)
  const top = GROUND - height
  const columns = width > 13 ? 3 : 2
  const pane = width / (columns * 2 + 1)
  const floors = Math.floor((height - 4) / 7)
  return (
    <>
      <path d={`M${x + width} ${top}l${depth} ${-depth * 0.6}V${GROUND - depth * 0.6}L${x + width} ${GROUND}Z`} className="street-side" />
      <path d={`M${x} ${top}l${depth} ${-depth * 0.6}h${width}l${-depth} ${depth * 0.6}Z`} className="street-top" />
      <rect x={x} y={top} width={width} height={height} fill={fill} />
      {Array.from({ length: floors * columns }, (_, k) => (
        <rect key={k} x={x + pane * (1 + (k % columns) * 2)} y={top + 4 + Math.floor(k / columns) * 7} width={pane} height="3.4" className="tower-window" />
      ))}
    </>
  )
}

/**
 * A figure over time as a street: buildings from oldest to newest, and a tree where there was nothing.
 * The figure's icon stands on the tallest one. Without values there is only the sign.
 */
const Street = ({ values, icon: Icon }) => {
  const id = useId()
  const groups = values?.length > 1 ? groupsOf(values) : []
  const max = Math.max(...groups, 1)
  const slot = (WIDTH - EDGE * 2) / Math.max(groups.length, 1)
  const width = Math.min(slot * 0.62, 20)
  const heightOf = (value) => (value ? 4 + (value / max) * 32 : 0)
  const left = (i) => EDGE + slot * i + (slot - width) / 2 - 1
  // The newest of the tallest
  const tallest = groups.some(Boolean) ? groups.lastIndexOf(max) : -1
  const signX = tallest < 0 ? WIDTH / 2 : left(tallest) + width / 2 + 1
  const signY = tallest < 0 ? GROUND - 14 : GROUND - heightOf(max) - 3
  return (
    <Scene>
      <svg viewBox={`0 0 ${WIDTH} 80`} className="block w-full">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="street-from" />
            <stop offset="1" className="street-to" />
          </linearGradient>
        </defs>
        <rect y={GROUND} width={WIDTH} height="10" className="town-road" />
        <path d={`M0 ${GROUND + 5}H${WIDTH}`} className="town-lane" />
        {groups.map((value, i) => (value ? (
          <g key={i} className="town-rise" style={{ animationDelay: `${150 + i * 55}ms` }}><Building x={left(i)} width={width} height={heightOf(value)} fill={`url(#${id})`} /></g>
        ) : (
          <g key={i} transform={`translate(${EDGE + slot * (i + 0.5)} ${GROUND})`}>
            <path d="M0 0v-5" className="town-trunk" />
            <circle cy="-7" r="4" className="town-tree" />
            <circle cx="-1" cy="-8" r="2.2" className="town-tree-light" />
          </g>
        )))}
        {tallest < 0 ? <path d={`M${signX} ${GROUND}v-14`} className="town-post" /> : null}
        <g transform={`translate(${signX} ${signY})`}>
          <g className="street-sign">
            <path d="M-4-4L0 1L4-4Z" />
            <circle cy="-13" r="11" />
            <Icon x="-6.5" y="-19.5" width="13" height="13" strokeWidth="2.2" />
          </g>
        </g>
      </svg>
    </Scene>
  )
}

export default Street
