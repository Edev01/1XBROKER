import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { AnimatedNumber, SkeletonBlock } from '../../components/ui'
import { cn } from '../../lib/cn'
import { EASE } from '../../lib/motion'

/** Small line with a soft fill. Decorative: the card's text carries the meaning. */
const Sparkline = ({ values }) => {
  const max = Math.max(...values, 1)
  const points = values.map((v, i) => [(i / (values.length - 1)) * 100, 29 - (v / max) * 26])
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  return (
    <motion.svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-10 w-full text-[var(--tone)]"
      aria-hidden="true"
      initial={{ clipPath: 'inset(0 100% 0 0)' }}
      animate={{ clipPath: 'inset(0 0% 0 0)' }}
      transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}
    >
      <path d={`${line} L100 32 L0 32 Z`} fill="currentColor" opacity="0.18" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </motion.svg>
  )
}

const Trend = ({ delta, action, against, upIsGood = true }) => {
  const Icon = delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight
  const tone = delta === 0 ? 'text-muted' : (delta > 0) === upIsGood ? 'text-success-600 dark:text-success-300' : 'text-danger dark:text-rose-300'
  return (
    <span className="flex items-start gap-1">
      <Icon className={cn('mt-px size-4 shrink-0', tone)} aria-hidden="true" />
      <span>
        {delta === 0 ? `Same as ${against}` : (
          <><span className={cn('font-medium tabular-nums', tone)}>{Math.abs(delta).toLocaleString('en-US')} {delta > 0 ? 'more' : 'fewer'}</span>{action ? ` ${action}` : ''} than {against}</>
        )}
      </span>
    </span>
  )
}

/**
 * One key figure that opens its page. Leave `trend`, `note` or `spark` out when there is no data for them.
 * `text` replaces the number when the answer is a name.
 * `compact` leaves out the room for a small graph.
 * `order` also picks the card's colour.
 * trend: { delta, action, against, upIsGood }. spark: numbers, oldest first.
 */
export const StatCard = ({ to, state, icon: Icon, label, value, text, suffix, trend, note, spark, loading, unavailable = false, compact = false, order = 0 }) => (
  <Link
    to={to}
    state={state}
    style={{ animationDelay: `${order * 50}ms`, '--tone': `var(--color-series-${((order + 3) % 4) + 1})` }}
    className="tone-card glow-card card-enter flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 sm:p-5"
  >
    <span className="flex items-start justify-between gap-2">
      <span className="text-sm text-muted">{label}</span>
      <span className="flex tone-tile size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
    </span>
    <span className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[2rem] sm:leading-10">
      {loading ? <SkeletonBlock className="my-1 h-8 w-20" /> : unavailable ? <span className="text-muted" aria-label="Not available">–</span> : text ? <span className="line-clamp-2 text-xl leading-7 sm:text-2xl sm:leading-8" title={text}>{text}</span> : <><AnimatedNumber value={value} />{suffix}</>}
    </span>
    <span className={cn('mt-1 block text-xs text-muted', !compact && 'mb-3 min-h-9')}>
      {loading ? <SkeletonBlock className="h-4 w-full max-w-36" /> : unavailable ? 'Could not be loaded' : trend ? <Trend {...trend} /> : note}
    </span>
    {compact ? null : <span className="mt-auto block h-10">
      {loading ? <SkeletonBlock className="h-10 w-full" /> : !unavailable && spark?.length > 1 ? <Sparkline values={spark} /> : null}
    </span>}
  </Link>
)
