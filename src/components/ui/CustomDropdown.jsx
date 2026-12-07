import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import DropdownPortal from './DropdownPortal'
import { cn } from '../../lib/cn'

/**
 * Single-choice dropdown.
 * Keyboard: arrows, Home and End move, Enter or Space selects, Escape closes, letters jump.
 * Focus stays on the button, so it also works inside dialogs.
 */
const CustomDropdown = ({
  label,
  ariaLabel,
  value,
  options = [],
  onChange,
  formatOption = (o) => o,
  disabled = false,
  className = '',
  placeholder = 'Select',
  minMenuWidth = 0,
  buttonClassName = '',
}) => {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const ref = useRef(null)
  const menuRef = useRef(null)
  const typed = useRef({ text: '', at: 0 })

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (e) => {
      if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id])

  const hasValue = value !== null && value !== undefined && value !== ''
  const name = ariaLabel || label || placeholder

  const show = () => {
    setActive(Math.max(0, options.indexOf(value)))
    setOpen(true)
  }

  const choose = (index) => {
    if (index < 0 || index >= options.length) return
    onChange(options[index])
    setOpen(false)
  }

  const jumpTo = (key) => {
    const now = Date.now()
    typed.current = { text: (now - typed.current.at < 600 ? typed.current.text : '') + key.toLowerCase(), at: now }
    const index = options.findIndex((o) => String(formatOption(o)).toLowerCase().startsWith(typed.current.text))
    if (index >= 0) setActive(index)
  }

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    const last = options.length - 1
    const moves = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    }
    if (e.key in moves) {
      e.preventDefault()
      setActive(moves[e.key])
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Escape') {
      // Close only the menu, not a dialog behind it
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    } else if (e.key === 'Tab') {
      setOpen(false)
    } else if (e.key.length === 1) {
      jumpTo(e.key)
    }
  }

  return (
    <div ref={ref} className={cn('relative min-w-0', className)}>
      {label ? <span className="mb-1 block text-sm font-medium text-muted">{label}</span> : null}
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={`${name}: ${hasValue ? formatOption(value) : 'not set'}`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={cn(
          'flex h-11 w-full items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 text-left text-sm transition-colors hover:border-line-strong disabled:opacity-60',
          hasValue ? 'text-ink' : 'text-muted',
          buttonClassName,
        )}
      >
        <span className="truncate">{hasValue ? formatOption(value) : placeholder}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <DropdownPortal anchorRef={ref} menuRef={menuRef} open={open} minWidth={minMenuWidth}>
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={name}
          className="animate-fadeIn overflow-y-auto overscroll-contain rounded-md border border-line bg-surface py-1 shadow-xl"
          style={{ maxHeight: 'var(--dropdown-max-h, 240px)' }}
        >
          {options.map((option, index) => (
            <li
              key={option}
              id={`${id}-${index}`}
              role="option"
              aria-selected={value === option}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(index)}
              className={cn(
                'flex min-h-10 cursor-pointer items-center justify-between gap-3 whitespace-nowrap px-3 text-sm text-ink',
                index === active && 'bg-sunken',
                value === option && 'font-medium',
              )}
            >
              {formatOption(option)}
              {value === option ? <Check className="size-4 shrink-0 text-link" aria-hidden="true" /> : null}
            </li>
          ))}
        </ul>
      </DropdownPortal>
    </div>
  )
}

export default CustomDropdown
