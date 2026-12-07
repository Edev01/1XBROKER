import { Link } from 'react-router-dom'
import Scene from '../../components/town/Scene'
import { SkeletonBlock } from '../../components/ui'
import { cn } from '../../lib/cn'
import { n } from './chartTheme'
import { Panel } from './Panel'

const Wheel = ({ x }) => (
  <g transform={`translate(${x} 18)`}>
    <circle r="4" className="race-tyre" />
    <path d="M-2.4 0h4.8M0-2.4v4.8" className="race-spokes" />
  </g>
)

/** Seen from the side, heading right. The leader carries a flag. */
const Car = ({ leader }) => (
  <svg viewBox="0 0 48 24" className={cn('race-car', leader && 'race-leader')}>
    <path d="M46 12l14-3v10l-14-3Z" className="race-beam" />
    {leader ? <path d="M9 10V0l9 3-9 3" className="race-flag" /> : null}
    <path d="M3 18v-6q0-2 2-2.5l7-1 5-5q1-1 2.500-1H29q1.500 0 2.500 1l5 5.500 7 1.200q2.500.5 2.500 3V18Z" className="race-body" />
    <path d="M15 9l4-4h5v4ZM26 5h3l4 4h-7Z" className="race-glass" />
    <Wheel x={13} />
    <Wheel x={36} />
  </svg>
)

/** The busiest areas as a race. How far a car has come is its number of listings against the leader's. */
const TrendingAreas = ({ trending, days, finished, order }) => {
  const ready = trending && (trending.days === days || finished)
  const top = trending?.areas[0]?.count
  const covered = ready ? trending.days : days
  return (
    <Panel title="Trending areas" order={order} description={`The further the car, the more new listings ${covered === 1 ? 'today' : `in the last ${covered} days`}`}>
      {finished && !trending?.areas.length ? <p className="text-sm text-muted">No listings with an area in this period.</p> : ready ? (
        <ol className="-mx-2 -my-1">
          {trending.areas.map(({ name, city, count }, i) => (
            <li key={`${name}|${city}`}>
              <Link to="/search" state={{ filters: { location: name, ...(city ? { city } : {}) } }} className="race-lane block rounded-xl px-2 py-2.5">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate"><span className="font-medium text-ink">{name}</span>{city ? <span className="ml-2 text-muted">{city}</span> : null}</span>
                  <span className="text-base font-semibold tabular-nums text-ink">{n(count)}<span className="sr-only"> new listings</span></span>
                </span>
                <Scene className="race-road mt-1.5">
                  <span className="race-trip" style={{ width: `max(52px, ${(count / top) * 100}%)`, animationDelay: `${150 + i * 130}ms` }}><Car leader={i === 0} /></span>
                </Scene>
              </Link>
            </li>
          ))}
        </ol>
      ) : <div role="status" aria-label="Loading trending areas" className="space-y-3">{[1, 2, 3, 4, 5].map((k) => <SkeletonBlock key={k} className="h-14" />)}</div>}
    </Panel>
  )
}

export default TrendingAreas
