import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton } from './Button'

const PAD = 8

/**
 * Floating list of actions. `at` is the rectangle it opens beside (a point works too).
 * Items: { label, icon, onSelect, danger, disabled }, or null for a divider.
 */
export const MenuPanel = ({ at, items, label, onClose }) => {
  const ref = useRef(null)
  const [position, setPosition] = useState({ left: 0, top: 0, visibility: 'hidden' })

  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = ref.current
    const alignRight = at.right > at.left
    const left = alignRight ? at.right - width : at.left
    const fitsBelow = at.bottom + height + PAD <= window.innerHeight
    const top = fitsBelow ? at.bottom : at.top - height
    setPosition({
      left: Math.max(PAD, Math.min(left, window.innerWidth - width - PAD)),
      top: Math.max(PAD, Math.min(top, window.innerHeight - height - PAD)),
    })
  }, [at])

  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  const placed = position.visibility !== 'hidden'
  useEffect(() => {
    if (placed) ref.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })
  }, [placed])

  useEffect(() => {
    const close = () => closeRef.current({ restoreFocus: false })
    const onPointerDown = (event) => {
      // Pressing the open menu's own button is handled by its click
      if (event.target.closest?.('[aria-haspopup="menu"][aria-expanded="true"]')) return
      if (!ref.current?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', close)
    }
  }, [])

  const onKeyDown = (event) => {
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose({ restoreFocus: true })
      return
    }
    const options = [...ref.current.querySelectorAll('[role="menuitem"]:not([disabled])')]
    const index = options.indexOf(document.activeElement)
    const next = {
      ArrowDown: options[(index + 1) % options.length],
      ArrowUp: options[(index - 1 + options.length) % options.length],
      Home: options[0],
      End: options[options.length - 1],
    }[event.key]
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
      style={{ position: 'fixed', zIndex: 80, ...position }}
      className="min-w-52 animate-scaleUp rounded-2xl border border-line bg-surface p-1 shadow-xl"
    >
      {items.map((item, index) => (item ? (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={item.disabled}
          onClick={() => {
            // Focus goes back first, so a dialog opened by the action can return it there later
            onClose({ restoreFocus: true })
            item.onSelect()
          }}
          className={cn(
            'flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-sunken disabled:opacity-50',
            item.danger ? 'text-danger dark:text-rose-300' : 'text-ink',
          )}
        >
          {item.icon ? <item.icon className="size-4 shrink-0" aria-hidden="true" /> : null}
          {item.label}
        </button>
      ) : (
        <div key={`divider-${index}`} role="separator" className="my-1 border-t border-line" />
      )))}
    </div>,
    document.body,
  )
}

/** Icon button that opens a menu of actions. */
export const ActionMenu = ({ label, items, icon = Ellipsis, className }) => {
  const [at, setAt] = useState(null)
  const buttonRef = useRef(null)
  return (
    <>
      <span ref={buttonRef} className="inline-flex">
        <IconButton
          icon={icon}
          label={label}
          aria-haspopup="menu"
          aria-expanded={Boolean(at)}
          className={className}
          onClick={(event) => {
            event.stopPropagation()
            setAt(at ? null : event.currentTarget.getBoundingClientRect())
          }}
        />
      </span>
      {at ? (
        <MenuPanel
          at={at}
          items={items}
          label={label}
          onClose={({ restoreFocus }) => {
            setAt(null)
            if (restoreFocus) buttonRef.current?.querySelector('button')?.focus()
          }}
        />
      ) : null}
    </>
  )
}

/** Rectangle for opening a menu at the pointer. */
export const pointOf = (event) => ({
  left: event.clientX, right: event.clientX, top: event.clientY, bottom: event.clientY,
})
