import { cn } from '../../lib/cn'

export const Card = ({ as: Tag = 'div', interactive = false, className, ...props }) => (
  <Tag
    className={cn(
      'rounded-2xl border border-line bg-surface',
      interactive && 'transition duration-200 hover:-translate-y-0.5 hover:border-accent-deep hover:shadow-lg',
      className,
    )}
    {...props}
  />
)

const TONES = {
  neutral: 'bg-sunken text-ink',
  info: 'bg-brand-100 text-brand-700 dark:bg-brand-500/40 dark:text-brand-100',
  success: 'bg-success-100 text-success-700 dark:bg-success-500/30 dark:text-success-100',
  warning: 'bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-100',
  danger: 'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-100',
}

export const Badge = ({ tone = 'neutral', className, ...props }) => (
  <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', TONES[tone], className)} {...props} />
)

export const PageHeader = ({ title, description, actions }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      {description ? <p className="mt-1 max-w-prose text-sm text-muted">{description}</p> : null}
    </div>
    {actions}
  </div>
)

/** Tells people what is missing and what to do next. */
export const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="flex flex-col items-center px-6 py-16 text-center">
    {Icon ? <Icon className="mb-4 size-10 text-accent-deep" strokeWidth={1.5} aria-hidden="true" /> : null}
    <p className="text-base font-semibold text-ink">{title}</p>
    {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
    {action ? <div className="mt-5">{action}</div> : null}
  </div>
)

export const SkeletonBlock = ({ className }) => (
  <div className={cn('animate-pulse rounded-md bg-sunken', className)} aria-hidden="true" />
)

/** Standard page width and the gentle entrance every screen shares. */
export const Page = ({ wide = false, className, ...props }) => (
  <div className={cn('page-enter mx-auto w-full p-4 sm:p-6 lg:p-8', wide ? 'max-w-[1600px]' : 'max-w-6xl', className)} {...props} />
)

/** Titled block of content. */
export const Section = ({ title, description, actions, className, children }) => (
  <Card as="section" className={cn('p-5 sm:p-6', className)}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 max-w-prose text-sm text-muted">{description}</p> : null}
      </div>
      {actions}
    </div>
    {children}
  </Card>
)

/**
 * Columns: { key, header, align, render, hideLabel, className }. The first column names the row.
 * On phones each row becomes a block of label and value pairs.
 */
export const Table = ({ columns, rows, rowKey, caption, empty, onRowClick, bare = false }) => (
  <Card className={cn('relative overflow-x-auto', bare && 'rounded-none border-0 bg-transparent')}>
    <table role="table" className="w-full text-left text-sm max-md:block">
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className="border-b border-line bg-canvas max-md:sr-only">
        <tr role="row">
          {columns.map((c) => (
            <th key={c.key} role="columnheader" scope="col" className={cn('whitespace-nowrap px-4 py-3 font-medium text-muted', c.align === 'right' && 'text-right', c.className)}>
              {c.hideLabel ? <span className="sr-only">{c.header}</span> : c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="divide-y divide-line max-md:block">
        {rows.length ? rows.map((row) => (
          <tr
            key={rowKey(row)}
            role="row"
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={cn('transition-colors hover:bg-canvas max-md:block max-md:py-3', onRowClick && 'cursor-pointer')}
          >
            {columns.map((c, index) => (
              <td
                key={c.key}
                role="cell"
                className={cn(
                  'px-4 py-3 max-md:flex max-md:items-center max-md:justify-between max-md:gap-4 max-md:py-1.5',
                  c.align === 'right' && 'tabular-nums md:text-right',
                  c.className,
                )}
              >
                {index > 0 && !c.hideLabel ? <span className="text-muted md:hidden" aria-hidden="true">{c.header}</span> : null}
                {c.render ? c.render(row) : row[c.key]}
              </td>
            ))}
          </tr>
        )) : (
          <tr role="row" className="max-md:block"><td role="cell" colSpan={columns.length} className="px-4 py-10 text-center text-muted max-md:block">{empty}</td></tr>
        )}
      </tbody>
    </table>
  </Card>
)
