import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { AnimatedNumber } from './Controls'
import { SkeletonBlock } from './Surface'

const NOTICE = {
  danger: { icon: CircleAlert, box: 'border-danger', mark: 'text-danger dark:text-rose-300' },
  warning: { icon: TriangleAlert, box: 'border-amber-400 dark:border-amber-500/60', mark: 'text-warning' },
  info: { icon: Info, box: 'border-line', mark: 'text-link' },
}

/** Message that stays on the page: what happened, and what to do about it. */
export const Notice = ({ tone = 'info', title, action, className, children }) => {
  const { icon: Icon, box, mark } = NOTICE[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-surface p-4 text-sm', box, className)}
    >
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <Icon className={cn('mt-0.5 size-4 shrink-0', mark)} aria-hidden="true" />
        <div className="min-w-0">
          {title ? <p className="font-medium text-ink">{title}</p> : null}
          {children ? <div className="text-muted">{children}</div> : null}
        </div>
      </div>
      {action}
    </div>
  )
}

/** Key figures in one panel. Items: { label, value, suffix, note }, or { label, text } for a figure that isn't counted up. */
export const StatStrip = ({ items, loading = false, className }) => (
  <dl className={cn('flex flex-wrap gap-px overflow-hidden rounded-2xl border border-line bg-line', className)}>
    {items.map((item) => (
      <div key={item.label} className="min-w-36 flex-1 bg-surface px-5 py-4">
        <dt className="text-sm text-muted">{item.label}</dt>
        <dd className="mt-1 text-2xl font-semibold text-ink">
          {loading || item.loading ? <SkeletonBlock className="my-1 h-6 w-16" /> : (
            item.text ?? <><AnimatedNumber value={Number(item.value) || 0} />{item.suffix}</>
          )}
        </dd>
        {item.note ? <dd className="mt-0.5 text-xs text-muted">{loading || item.loading ? <>&nbsp;</> : item.note}</dd> : null}
      </div>
    ))}
  </dl>
)

/** Tick that draws itself once. Confirms that something was saved. */
export const SuccessTick = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cn('shrink-0 text-success-500 dark:text-success-300', className)} aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <motion.path d="m8 12.5 2.7 2.7L16 9.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.28, delay: 0.1 }} />
  </svg>
)
