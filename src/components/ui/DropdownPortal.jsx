import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const VIEWPORT_PAD = 8
const GAP = 4

const DropdownPortal = ({ anchorRef, open, children, minWidth = 0, menuRef, maxMenuHeight = 240 }) => {
  const [style, setStyle] = useState(null)

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) {
      setStyle(null)
      return
    }

    const update = () => {
      if (!anchorRef.current) return
      const rect = anchorRef.current.getBoundingClientRect()
      const width = Math.max(rect.width, minWidth)
      let left = rect.left
      if (left + width > window.innerWidth - VIEWPORT_PAD) {
        left = window.innerWidth - width - VIEWPORT_PAD
      }

      const spaceBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_PAD
      const spaceAbove = rect.top - GAP - VIEWPORT_PAD
      // Open upwards only when below is too tight and above has more room
      const openUp = spaceBelow < maxMenuHeight && spaceAbove > spaceBelow
      const maxHeight = Math.min(maxMenuHeight, Math.max(0, openUp ? spaceAbove : spaceBelow))

      setStyle({
        position: 'fixed',
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + GAP }
          : { top: rect.bottom + GAP }),
        left: Math.max(VIEWPORT_PAD, left),
        width,
        zIndex: 9999,
        ['--dropdown-max-h']: `${maxHeight}px`,
      })
    }

    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [open, anchorRef, minWidth, maxMenuHeight])

  if (!open || !style) return null
  return createPortal(
    <div ref={menuRef} style={style}>
      {children}
    </div>,
    document.body,
  )
}

export default DropdownPortal
