import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

const VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  secondary: 'border border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken',
  ghost: 'text-ink hover:bg-sunken',
  danger: 'bg-danger text-white hover:bg-danger-hover',
}

const SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
}

const BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium transition duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

export const Button = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  className,
  children,
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
    {...props}
  >
    {loading ? (
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
    ) : Icon ? (
      <Icon className="size-4" aria-hidden="true" />
    ) : null}
    {children}
  </button>
)

/** Icon-only button. `label` is required: it is what screen readers announce. */
export const IconButton = ({ icon: Icon, label, variant = 'ghost', className, type = 'button', ...props }) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    className={cn(BASE, VARIANTS[variant], 'size-10', className)}
    {...props}
  >
    <Icon className="size-5" aria-hidden="true" />
  </button>
)
