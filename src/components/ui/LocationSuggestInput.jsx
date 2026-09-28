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
  const wrapRef = useRef(null)
  const abortRef = useRef(null)
  const debounceRef = useRef(null)
  const skipFetchRef = useRef(false)

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current?.contains(e.target)) return
      setOpen(false)
      setActiveIndex(-1)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const filterKey = [
    filters?.purpose,
    filters?.city,
    filters?.status,
    filters?.propertyType,
    filters?.propertySubType,
  ].join('|')

  useEffect(() => {
    if (skipFetchRef.current) {
      skipFetchRef.current = false
      return undefined
    }

    const q = String(value || '').trim()
    if (!q) {
      setSuggestions([])
      setOpen(false)
      setLoading(false)
      return undefined
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)

      propertyApi
        .suggestPlaces(q, { limit: 18, signal: controller.signal, filters: filters || {} })
        .then((res) => {
          if (controller.signal.aborted) return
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
  }, [value, filterKey, filters])

  useEffect(() => () => {
    if (abortRef.current) abortRef.current.abort()
    if (debounceRef.current) clearTimeout(debounceRef.current)
  }, [])

  const pick = (item) => {
    const label = item?.label || ''
    skipFetchRef.current = true
    onChange(label)
    setSuggestions([])
    setOpen(false)
    setActiveIndex(-1)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault()
        pick(suggestions[activeIndex])
        return
      }
      setOpen(false)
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

  const showMenu = open && (loading || suggestions.length > 0)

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
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (suggestions.length > 0 || String(value || '').trim()) setOpen(true)
        }}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={showMenu}
        aria-autocomplete="list"
        className={inputClassName}
      />
      {loading && (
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
