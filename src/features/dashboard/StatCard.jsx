import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import Street from '../../components/town/Street'
import { AnimatedNumber, SkeletonBlock } from '../../components/ui'
import { cn } from '../../lib/cn'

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
 * `compact` leaves out the street.
 * `order` also picks the card's colour.
 * trend: { delta, action, against, upIsGood }. spark: numbers, oldest first, drawn as a street.
 */
export const StatCard = ({ to, state, icon: Icon, label, value, text, suffix, trend, note, spark, loading, unavailable = false, compact = false, order = 0 }) => (
  <Link
    to={to}
    state={state}
    style={{ animationDelay: `${order * 50}ms`, '--tone': `var(--color-series-${((order + 3) % 4) + 1})` }}
    className="tone-card glow-card card-enter flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface"
  >
    <span className="flex items-start justify-between gap-2 px-4 pt-4 sm:px-5">
      <span className="text-sm font-medium text-muted">{label}</span>
      {compact ? <span className="tone-tile flex size-10 shrink-0 items-center justify-center rounded-xl"><Icon className="size-5" strokeWidth={1.75} aria-hidden="true" /></span> : null}
    </span>
    <span className={cn('px-4 text-2xl font-semibold tracking-tight text-ink sm:px-5 sm:text-[2rem] sm:leading-10', !compact && 'mt-1')}>
      {loading ? <SkeletonBlock className="my-1 h-8 w-20" /> : unavailable ? <span className="text-muted" aria-label="Not available">–</span> : text ? <span className="line-clamp-2 text-xl leading-7 sm:text-2xl sm:leading-8" title={text}>{text}</span> : <><AnimatedNumber value={value} />{suffix}</>}
    </span>
    <span className={cn('mt-1 block px-4 text-xs text-muted sm:px-5', compact ? 'pb-4' : 'mb-2 min-h-9')}>
      {loading ? <SkeletonBlock className="h-4 w-full max-w-36" /> : unavailable ? 'Could not be loaded' : trend ? <Trend {...trend} /> : note}
    </span>
    {compact ? null : (
      <span className="mt-auto block">
        {loading ? <SkeletonBlock className="mx-4 mb-4 h-14 sm:mx-5" /> : <Street values={unavailable ? null : spark} icon={Icon} />}
      </span>
    )}
  </Link>
)
