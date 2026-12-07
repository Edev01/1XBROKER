import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

/** Titled dashboard block. `order` sets its place in the entrance sequence. */
export const Panel = ({ title, description, actions, order = 0, className, children }) => (
  <section
    aria-label={title}
    style={{ animationDelay: `${order * 50}ms` }}
    className={cn('card-enter relative min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5', className)}
  >
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description ? <div className="mt-0.5 text-sm text-muted">{description}</div> : null}
      </div>
      {actions}
    </div>
    {children}
  </section>
)

export const PanelLink = ({ className, ...props }) => (
  <Link className={cn('rounded-sm text-sm font-medium text-link underline-offset-2 hover:underline', className)} {...props} />
)

export const QuickActions = ({ actions, order }) => (
  <Panel title="Quick actions" order={order}>
    <ul className="grid grid-cols-2 gap-2">
      {actions.map(({ to, label, icon: Icon, onClick }, index) => (
        <li key={to}>
          <Link to={to} onClick={onClick} style={{ '--tone': `var(--color-series-${(index % 4) + 1})` }} className="glow-card flex h-full flex-col gap-3 rounded-md border border-line p-3 text-sm font-medium text-ink">
            <span className="tone-tile flex size-9 items-center justify-center rounded-xl"><Icon className="size-5" strokeWidth={1.75} aria-hidden="true" /></span>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  </Panel>
)

/** Soft pulse for a live state. The words beside it carry the meaning. */
export const StatusDot = ({ tone }) => {
  const color = { success: 'bg-success-500 dark:bg-success-400', warning: 'bg-amber-500', danger: 'bg-danger' }[tone]
  return (
    <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
      <span className={cn('status-pulse absolute inset-0 rounded-full', color)} />
      <span className={cn('relative size-2.5 rounded-full', color)} />
    </span>
  )
}
