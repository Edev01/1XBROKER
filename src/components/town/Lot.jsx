import { box, shape, xy } from './iso'
import { heightOf } from './heights'
import { Pin, Structure, Tree } from './Shapes'
import Scene from './Scene'

const SLAB = box(-0.55, 1.55, -0.55, 1.55, -6, 0)
const LAND = shape([-0.4, -0.4], [1.4, -0.4], [1.4, 1.1], [-0.4, 1.1])

/** Dearer listings get taller buildings: from about 30 lac to 30 crore for a sale, 10 thousand to 10 lac for a rent. */
const tallOf = ({ price, purpose }) => {
  const amount = Number(price)
  if (!(amount > 0)) return 0.3
  return Math.min(1, Math.max(0, (Math.log10(amount) - (purpose === 'Rent' ? 4 : 6.5)) / 2))
}

/** One listing on its own piece of land. The pin lands on it when its card is pointed at. */
const Lot = ({ kind, property, order = 0, newest = false, className }) => {
  const tall = tallOf(property)
  const [x, y] = xy(0.5, 0.5, heightOf(kind, tall))
  return (
    <Scene className={className}>
      <svg viewBox="-48 -62 96 100" className="absolute inset-0 size-full">
        <path d={SLAB.left} className="town-slab-left" />
        <path d={SLAB.right} className="town-slab-right" />
        <path d={SLAB.top} className="town-road" />
        <path d={LAND} className="town-land" />
        <Tree i={-0.7} j={-0.6} size={4} />
        <Tree i={0.65} j={-0.75} size={5} />
        <g className="town-rise" style={{ animationDelay: `${120 + order * 70}ms` }}><Structure kind={kind} i={0} j={0} tall={tall} /></g>
        <Tree i={-0.75} j={0.45} size={4.5} />
        {newest ? (
          <g transform={`translate(${x} ${y})`}>
            <circle r="2.4" className="town-beacon-ring" />
            <circle r="2.4" className="town-beacon" />
          </g>
        ) : null}
        <g transform={`translate(${x} ${y - 1})`}><g className="lot-pin"><Pin /></g></g>
      </svg>
    </Scene>
  )
}

export default Lot
