import { useId, useState } from 'react'
import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { cn } from '../../lib/cn'

const CONTROL =
  'w-full rounded-md border bg-surface px-3 text-sm text-ink transition-colors placeholder:text-muted disabled:opacity-60'

/** Label, hint and error wiring shared by every form control. */
const Field = ({ id, label, hint, error, optional, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
      {label}
      {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
    </label>
    {children}
    {error ? (
      <p id={`${id}-note`} className="mt-1.5 flex items-start gap-1.5 text-sm text-danger dark:text-rose-300">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {error}
      </p>
    ) : hint ? (
      <p id={`${id}-note`} className="mt-1.5 text-sm text-muted">{hint}</p>
    ) : null}
  </div>
)

const controlProps = (id, { hint, error }) => ({
  id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': hint || error ? `${id}-note` : undefined,
})

const borderFor = (error) => (error ? 'border-danger' : 'border-line-strong hover:border-ink')

export const Input = ({ label, hint, error, optional, className, id: givenId, ...props }) => {
  const autoId = useId()
  const id = givenId || autoId
  return (
    <Field {...{ id, label, hint, error, optional }}>
      <input {...controlProps(id, { hint, error })} className={cn(CONTROL, 'h-11', borderFor(error), className)} {...props} />
    </Field>
  )
}

export const PasswordInput = ({ label, hint, error, className, id: givenId, ...props }) => {
  const autoId = useId()
  const id = givenId || autoId
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <Field {...{ id, label, hint, error }}>
      <div className="relative">
        <input
          {...controlProps(id, { hint, error })}
          className={cn(CONTROL, 'h-11 pr-11', borderFor(error), className)}
          {...props}
          type={visible ? 'text' : 'password'}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted hover:text-ink"
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
      </div>
    </Field>
  )
}

export const Textarea = ({ label, hint, error, optional, className, id: givenId, rows = 5, ...props }) => {
  const autoId = useId()
  const id = givenId || autoId
  return (
    <Field {...{ id, label, hint, error, optional }}>
      <textarea rows={rows} {...controlProps(id, { hint, error })} className={cn(CONTROL, 'resize-y py-2.5', borderFor(error), className)} {...props} />
    </Field>
  )
}

/** Native select for simple forms. `options` is a list of { value, label }. */
export const Select = ({ label, hint, error, options = [], className, id: givenId, ...props }) => {
  const autoId = useId()
  const id = givenId || autoId
  return (
    <Field {...{ id, label, hint, error }}>
      <select {...controlProps(id, { hint, error })} className={cn(CONTROL, 'h-11', borderFor(error), className)} {...props}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )
}

export const Checkbox = ({ label, className, ...props }) => (
  <label className={cn('inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink', className)}>
    <input type="checkbox" className="size-4 accent-steel dark:accent-accent" {...props} />
    {label}
  </label>
)
