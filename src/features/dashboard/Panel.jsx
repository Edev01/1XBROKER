import { Link } from 'react-router-dom'
import Shopfront from '../../components/town/Shopfront'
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

/** A street of shops, one for each thing to do. */
export const QuickActions = ({ actions, order }) => (
  <Panel title="Quick actions" order={order}>
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {actions.map(({ to, label, hint, icon, onClick }, index) => (
        <li key={to}>
          <Link to={to} onClick={onClick} style={{ '--tone': `var(--color-series-${(index % 4) + 1})` }} className="tone-card glow-card shop flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface pt-3">
            <Shopfront icon={icon} order={index} />
            <span className="px-4 pb-4 pt-3">
              <span className="block text-base font-semibold text-ink">{label}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </span>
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
