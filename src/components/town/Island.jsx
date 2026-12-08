import { useMemo } from 'react'
import { SERIES } from '../../features/dashboard/chartTheme'
import { box, tile, xy } from './iso'
import { heightOf } from './heights'
import { Structure, Tree } from './Shapes'

/** The same word always gives the same numbers, so a page keeps its own neighbourhood. */
const numbersFrom = (word) => {
  let seed = [...word].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 99991, 7)
  return () => {
    seed = (seed * 1103 + 12347) % 99991
    return seed / 99991
  }
}

const roofOf = (lot) => xy(lot.i + 0.5, lot.j + 0.5, heightOf(lot.kind, lot.tall * 0.7))

/** Signs go to buildings spread from back to front, each on the nearest one where it covers no other sign. */
const placeSigns = (built, signs) => {
  const chosen = []
  for (let k = 0; k < signs; k += 1) {
    const wanted = Math.floor(((k + 0.5) / signs) * built.length)
    const isFree = (lot) => {
      const [x, y] = roofOf(lot)
      return chosen.every((other) => Math.hypot(x - roofOf(other)[0], y - roofOf(other)[1]) > 36)
    }
    const lot = built
      .map((item, at) => ({ item, away: Math.abs(at - wanted) }))
      .sort((a, b) => a.away - b.away)
      .find(({ item }) => isFree(item))
    if (lot) chosen.push(lot.item)
  }
  return chosen
}

/**
 * A small floating neighbourhood, for decoration only. `name` decides which buildings stand where.
 * With an `icon`, a few buildings hold it up on a sign.
 */
const Island = ({ name, icon: Icon, size = 4, signs = 2, className }) => {
  const lots = useMemo(() => {
    const next = numbersFrom(name)
    return Array.from({ length: size * size }, (_, k) => ({ i: k % size, j: Math.floor(k / size), roll: next(), kind: Math.floor(next() * 4), tall: next() }))
      .sort((a, b) => a.i + a.j - b.i - b.j)
  }, [name, size])
  const built = lots.filter((lot) => lot.roll > 0.28)
  const signed = Icon ? placeSigns(built, signs) : []
  const slab = box(-0.3, size + 0.3, -0.3, size + 0.3, -9, 0)
  const half = (size + 0.6) * 20
  return (
    <svg viewBox={`${-half} -78 ${half * 2} ${size * 20 + 96}`} className={className} aria-hidden="true">
      <path d={slab.left} className="town-slab-left" />
      <path d={slab.right} className="town-slab-right" />
      <path d={slab.top} className="town-road" />
      <path d={tile(0, 0, size)} className="town-land" />
      {lots.map((lot, k) => (lot.roll > 0.28 ? (
        <g key={`${lot.i},${lot.j}`} className="town-rise" style={{ '--tone': SERIES[lot.kind], animationDelay: `${120 + k * 22}ms` }}>
          <Structure kind={lot.kind} i={lot.i} j={lot.j} tall={lot.tall * 0.7} />
        </g>
      ) : <Tree key={`${lot.i},${lot.j}`} i={lot.i} j={lot.j} size={4 + lot.roll * 5} />))}
      {signed.map((lot, k) => {
        const [x, y] = roofOf(lot)
        return (
          <g key={`${lot.i},${lot.j}`} transform={`translate(${x} ${y})`}>
            <g className="island-sign" style={{ animationDelay: `${420 + k * 110}ms, ${k * -1300}ms` }}>
              <path d="M-5-5L0 1L5-5Z" />
              <circle cy="-16" r="13" />
              <Icon x="-7.5" y="-23.5" width="15" height="15" strokeWidth="2" />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export default Island
