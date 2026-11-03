import { useEffect, useRef, useState } from 'react'
import { propertyApi } from '../../api'

const KIND_LABEL = {
  city: 'City',
  area: 'Area',
  street: 'Street',
  phase: 'Phase',
  vicinity: 'Place',
  group: 'All',
}

/**
 * Fast place-name autocomplete — names only (no hit counts).
 * Suggest API runs only while the input is focused / being edited.
 */
const LocationSuggestInput = ({
  value,
  onChange,
  onSubmit,
  filters = null,
  placeholder = 'Scheme 33, DHA Phase 6...',
  className = '',
  inputClassName = '',
}) => {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [activeIndex, setActiveIndex] = useState(-1)
  const [focused, setFocused] = useState(false)
  const wrapRef = useRef(null)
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
      if (wrapRef.current?.contains(e.target)) return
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

      propertyApi
        .suggestPlaces(q, { limit: /bahria|btk|precinct|precint/i.test(q) ? 60 : 18, signal: controller.signal, filters: filters || {} })
        .then((res) => {
          if (controller.signal.aborted || suppressUntilEditRef.current || !focused) return
          const list = res?.data?.suggestions || res?.suggestions || []
          setSuggestions(Array.isArray(list) ? list : [])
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
    }, 80)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey covers filter fields; focused gates API
  }, [focused, value, filterKey])

  useEffect(() => () => {
    cancelPending()
  }, [])

  const pick = (item) => {
    const label = item?.label || ''
    suppressUntilEditRef.current = true
    cancelPending()
    onChange(label)
    setSuggestions([])
    setOpen(false)
    setActiveIndex(-1)
    setFocused(false)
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

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <span className="pointer-events-none absolute inset-y-0 left-3 z-[1] flex items-center text-slate-400">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" />
        </svg>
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
            if (!wrapRef.current?.contains(document.activeElement)) {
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
        aria-expanded={showMenu}
        aria-autocomplete="list"
        className={inputClassName}
      />
      {loading && focused && !suppressUntilEditRef.current && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
        </span>
      )}

      {showMenu && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 overflow-hidden rounded-xl border border-ps bg-ps-surface shadow-xl dark:border-slate-600 dark:bg-slate-800">
          <div className="max-h-56 overflow-y-auto overscroll-contain py-1">
            {loading && suggestions.length === 0 && (
              <p className="px-3 py-2.5 text-xs font-medium text-slate-400">Searching places…</p>
            )}
            {suggestions.map((item, index) => {
              const active = index === activeIndex
              const kind = KIND_LABEL[item.kind] || 'Place'
              return (
                <button
                  key={item.id || `${item.label}-${index}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(item)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition ${
                    active
                      ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <span className="min-w-0 truncate font-medium">{item.label}</span>
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                    {kind}
                  </span>
                </button>
              )
            })}
            {!loading && suggestions.length === 0 && (
              <p className="px-3 py-2.5 text-xs font-medium text-slate-400">No matching places</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default LocationSuggestInput
