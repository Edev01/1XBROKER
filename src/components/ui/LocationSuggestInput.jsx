import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, MapPin, Search, X } from 'lucide-react'
import { propertyApi } from '../../api'
import { cn } from '../../lib/cn'
import DropdownPortal from './DropdownPortal'

const KIND_LABEL = {
  city: 'City',
  area: 'Area',
  street: 'Street',
  phase: 'Phase',
  vicinity: 'Place',
  group: 'All',
}

const readSuggestions = (res) => {
  const raw =
    res?.data?.suggestions
    || res?.suggestions
    || (Array.isArray(res?.data) ? res.data : null)
    || (Array.isArray(res) ? res : null)
    || []
  return Array.isArray(raw) ? raw.filter((item) => item && (item.label || item.name)) : []
}

const suggestionLabel = (item) => item?.label || item?.name || ''

/**
 * Fast place-name autocomplete — names only (no hit counts).
 * Suggest API runs only while the input is focused / being edited.
 * Menu is portaled so it is not clipped by the scrollable search layout.
 */
const LocationSuggestInput = ({
  value,
  onChange,
  onSubmit,
  onPick,
  onClear,
  filters = null,
  placeholder = 'Scheme 33, DHA Phase 6...',
  label = 'Location',
  className = '',
  inputClassName = '',
}) => {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [activeIndex, setActiveIndex] = useState(-1)
  const [focused, setFocused] = useState(false)
  const wrapRef = useRef(null)
  const menuRef = useRef(null)
  const abortRef = useRef(null)
  const debounceRef = useRef(null)
  /** After a suggestion is picked, stay closed until the user edits again. */
  const suppressUntilEditRef = useRef(false)

  const filterKey = [
    filters?.purpose,
    filters?.city,
    filters?.status,
    filters?.propertyType,
    filters?.propertySubType,
  ].join('|')

  const cancelPending = () => {
    if (abortRef.current) abortRef.current.abort()
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setLoading(false)
  }

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
      setOpen(false)
      setActiveIndex(-1)
      setFocused(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  // Suggest API only while the field is active (focused) and not locked after a pick
  useEffect(() => {
    if (!focused || suppressUntilEditRef.current) {
      cancelPending()
      setOpen(false)
      return undefined
    }

    const q = String(value || '').trim()
    if (!q) {
      cancelPending()
      setSuggestions([])
      setOpen(false)
      return undefined
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (!focused || suppressUntilEditRef.current) return
      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      setOpen(true)

      propertyApi
        .suggestPlaces(q, { limit: /bahria|btk|precinct|precint/i.test(q) ? 60 : 18, signal: controller.signal, filters: filters || {} })
        .then((res) => {
          if (controller.signal.aborted || suppressUntilEditRef.current || !focused) return
          setSuggestions(readSuggestions(res))
          setOpen(true)
          setActiveIndex(-1)
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return
          setSuggestions([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 180)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (abortRef.current) abortRef.current.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey covers filter fields; focused gates API
  }, [focused, value, filterKey])

  useEffect(() => () => {
    cancelPending()
  }, [])

  const pick = (item) => {
    const next = suggestionLabel(item)
    suppressUntilEditRef.current = true
    cancelPending()
    onChange(next)
    setSuggestions([])
    setOpen(false)
    setActiveIndex(-1)
    setFocused(false)
    onPick?.(next)
  }

  const handleInputChange = (e) => {
    suppressUntilEditRef.current = false
    onChange(e.target.value)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault()
        pick(suggestions[activeIndex])
        return
      }
      suppressUntilEditRef.current = true
      cancelPending()
      setOpen(false)
      setFocused(false)
      onSubmit?.()
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
      return
    }
    if (!open || suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (i + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
    }
  }

  const showMenu = focused && open && !suppressUntilEditRef.current && (loading || suggestions.length > 0)
  const busy = loading && focused && !suppressUntilEditRef.current

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <span className="pointer-events-none absolute inset-y-0 left-4 z-[1] flex items-center text-muted">
        <Search className="size-5" aria-hidden="true" />
      </span>
      <input
        type="text"
        value={value}
        onChange={handleInputChange}
        onFocus={() => {
          setFocused(true)
          // Fresh focus on an already-picked value stays closed until user edits
        }}
        onBlur={() => {
          // Delay so option mousedown/click can run first
          window.setTimeout(() => {
            if (!wrapRef.current?.contains(document.activeElement) && !menuRef.current?.contains(document.activeElement)) {
              setFocused(false)
              setOpen(false)
              setActiveIndex(-1)
              cancelPending()
            }
          }, 0)
        }}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label={label}
        aria-expanded={showMenu}
        aria-autocomplete="list"
        className={inputClassName}
      />
      {busy ? (
        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-muted"><LoaderCircle className="size-5 animate-spin" aria-hidden="true" /></span>
      ) : value && onClear ? (
        <button type="button" onClick={onClear} aria-label="Clear location" className="absolute inset-y-0 right-1 my-auto flex size-10 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
          <X className="size-5" aria-hidden="true" />
        </button>
      ) : null}

      <DropdownPortal anchorRef={wrapRef} open={showMenu} menuRef={menuRef} maxMenuHeight={320}>
        <ul role="listbox" aria-label="Places" className="max-h-[var(--dropdown-max-h,20rem)] animate-fadeIn overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-2 shadow-xl">
          {busy && !suggestions.length ? (
            <li className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Looking up places…
            </li>
          ) : null}
          {suggestions.map((item, index) => (
            <li key={item.id || `${suggestionLabel(item)}-${index}`} role="option" aria-selected={index === activeIndex}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item)}
                className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-ink transition-colors', index === activeIndex ? 'bg-sunken' : 'hover:bg-sunken')}
              >
                <MapPin className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-base">{suggestionLabel(item)}</span>
                <span className="shrink-0 text-sm text-muted">{KIND_LABEL[item.kind] || 'Place'}</span>
              </button>
            </li>
          ))}
        </ul>
      </DropdownPortal>
    </div>
  )
}

export default LocationSuggestInput
