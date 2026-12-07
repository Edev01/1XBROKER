import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Open dialogs, oldest first. Only the top one reacts to the keyboard. */
const openDialogs = []

/** Keeps focus inside the panel, closes on Escape, and returns focus afterwards. */
export const useDialogFocus = (panelRef, onClose, enabled = true) => {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!enabled) return undefined
    const panel = panelRef.current
    const opener = document.activeElement
    const token = {}
    openDialogs.push(token)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const first = panel?.querySelector('[data-autofocus]') || panel
    first?.focus()

    const onKeyDown = (event) => {
      if (openDialogs[openDialogs.length - 1] !== token || event.defaultPrevented) return
      if (event.key === 'Escape') {
        closeRef.current?.()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length)
      if (!items.length) {
        event.preventDefault()
        return
      }
      const last = items[items.length - 1]
      const current = document.activeElement
      const inside = panel.contains(current)
      if (event.shiftKey && (!inside || current === items[0] || current === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (!inside || current === last)) {
        event.preventDefault()
        items[0].focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      openDialogs.splice(openDialogs.indexOf(token), 1)
      document.body.style.overflow = previousOverflow
      if (opener?.isConnected) opener.focus()
    }
  }, [panelRef, enabled])
}
