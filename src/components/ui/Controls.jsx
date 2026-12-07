import { useEffect, useId, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { DURATION, EASE } from '../../lib/motion'
import { Button } from './Button'

/** Switches between views. Arrow keys move between tabs. `tabs` is a list of { id, label }. */
export const Tabs = ({ tabs, value, onChange, label, round = false }) => {
  const groupId = useId()
  const refs = useRef({})

  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = tabs.findIndex((t) => t.id === value)
    const next = tabs[(index + step + tabs.length) % tabs.length]
    onChange(next.id)
    refs.current[next.id]?.focus()
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('inline-flex gap-1 bg-sunken p-1', round ? 'rounded-full' : 'rounded-md')}>
      {tabs.map((tab) => {
        const active = tab.id === value
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[tab.id] = el }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn('relative h-9 px-4 text-sm font-medium', round ? 'rounded-full' : 'rounded-md', active ? 'text-ink' : 'text-muted hover:text-ink')}
          >
            {active ? (
              <motion.span
                layoutId={`${groupId}-pill`}
                transition={{ duration: DURATION.base, ease: EASE }}
                className={cn('absolute inset-0 bg-surface shadow-sm dark:bg-primary', round ? 'rounded-full' : 'rounded-md')}
              />
            ) : null}
            <span className="relative">{tab.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Short hint shown on hover and keyboard focus. Wraps one focusable child. */
export const Tooltip = ({ content, side = 'top', className, children }) => {
  const id = useId()
  const [open, setOpen] = useState(false)
  const position = {
    top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
    right: 'left-full top-1/2 ml-2 -translate-y-1/2',
  }[side]
  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open ? (
        <span
          role="tooltip"
          id={id}
          className={cn('pointer-events-none absolute z-50 w-max max-w-64 animate-fadeIn rounded-md bg-steel px-2.5 py-1.5 text-xs text-white shadow-lg', position)}
        >
          {content}
        </span>
      ) : null}
    </span>
  )
}

/** Counts up to `value`. Jumps straight there when motion is turned off. */
export const AnimatedNumber = ({ value = 0, slow = false, className }) => {
  const reduceMotion = useReducedMotion()
  const shownRef = useRef(0)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (reduceMotion) return undefined
    const controls = animate(shownRef.current, value, {
      duration: slow ? 1.1 : 0.3,
      ease: EASE,
      onUpdate: (v) => {
        shownRef.current = v
        setShown(Math.round(v))
      },
    })
    return () => controls.stop()
  }, [value, slow, reduceMotion])

  return (
    <span className={cn('tabular-nums', className)}>
      <span aria-hidden="true">{(reduceMotion ? value : shown).toLocaleString('en-US')}</span>
      <span className="sr-only">{value.toLocaleString('en-US')}</span>
    </span>
  )
}

export const Pagination = ({ page, pageCount, onChange }) => {
  if (pageCount <= 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
      <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <span className="text-muted tabular-nums">Page {page} of {pageCount}</span>
      <Button variant="secondary" size="sm" icon={ChevronRight} disabled={page >= pageCount} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  )
}
