import { useEffect, useRef, useState } from 'react'
import { formatPriceRangeLabel } from '../PropertyFilters/PropertyFilters'
import DropdownPortal from './DropdownPortal'

const PRICE_PRESETS = [
 { label: 'All', priceMin: '', priceMax: '' },
 { label: '< 50 Lac', priceMin: '', priceMax: '5000000' },
 { label: '< 1 Cr', priceMin: '', priceMax: '10000000' },
 { label: '< 5 Cr', priceMin: '', priceMax: '50000000' },
 { label: '< 10 Cr', priceMin: '', priceMax: '100000000' },
 { label: '< 25 Cr', priceMin: '', priceMax: '250000000' },
 { label: '< 50 Cr', priceMin: '', priceMax: '500000000' },
 { label: '> 50 Cr', priceMin: '500000000', priceMax: '' },
]

const PriceRangeDropdown = ({
 priceMin,
 priceMax,
 onChange,
 hideLabel = false,
 placeholder = 'Price (PKR)',
 buttonClassName = '',
}) => {
 const [open, setOpen] = useState(false)
 const [localMin, setLocalMin] = useState(priceMin || '')
 const [localMax, setLocalMax] = useState(priceMax || '')
 const ref = useRef(null)
 const menuRef = useRef(null)

 useEffect(() => {
 setLocalMin(priceMin || '')
 setLocalMax(priceMax || '')
 }, [priceMin, priceMax, open])

 useEffect(() => {
 const handleClick = (e) => {
 if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
 setOpen(false)
 }
 document.addEventListener('mousedown', handleClick)
 return () => document.removeEventListener('mousedown', handleClick)
 }, [])

 const hasRange = !!(priceMin || priceMax)
 const getLabel = () => {
 if (!hasRange) return placeholder
 if (priceMin && priceMax) {
 return `${formatPriceRangeLabel(priceMin)} – ${formatPriceRangeLabel(priceMax)}`
 }
 if (priceMax) return `Up to ${formatPriceRangeLabel(priceMax)}`
 if (priceMin) return `From ${formatPriceRangeLabel(priceMin)}`
 return placeholder
 }

 const apply = () => {
 onChange({ priceMin: localMin, priceMax: localMax })
 setOpen(false)
 }

 const reset = () => {
 setLocalMin('')
 setLocalMax('')
 onChange({ priceMin: '', priceMax: '' })
 setOpen(false)
 }

 return (
 <div ref={ref} className="relative min-w-0">
 {!hideLabel && (
 <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
 Price (PKR)
 </span>
 )}
 <button
 type="button"
 onClick={() => setOpen((v) => !v)}
 className={`flex h-11 w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 text-left text-sm font-medium transition hover:border-slate-300 dark:border-slate-600 dark:bg-zinc-950 dark:text-slate-100 ${hasRange ? 'text-slate-700 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'} ${buttonClassName}`}
 >
 <span className="truncate">{getLabel()}</span>
 <svg className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
 </svg>
 </button>
    <DropdownPortal anchorRef={ref} menuRef={menuRef} open={open} minWidth={288} maxMenuHeight={320}>
      <div
        className="flex flex-col overflow-hidden rounded-xl border border-ps bg-ps-surface shadow-xl dark:border-slate-600"
        style={{ maxHeight: 'var(--dropdown-max-h, 320px)' }}
      >
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4">
 <div className="mb-3 flex items-center justify-between">
 <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Price (PKR)</span>
 </div>
 <div className="mb-3 grid grid-cols-2 gap-3">
 <div>
 <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Minimum</label>
 <input
 type="number"
 min="0"
 value={localMin}
 onChange={(e) => setLocalMin(e.target.value)}
 placeholder="0"
 className="h-10 w-full rounded-lg border border-ps bg-ps-surface px-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 bg-ps-input dark:text-slate-100"
 />
 </div>
 <div>
 <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Maximum</label>
 <input
 type="number"
 min="0"
 value={localMax}
 onChange={(e) => setLocalMax(e.target.value)}
 placeholder="Any"
 className="h-10 w-full rounded-lg border border-ps bg-ps-surface px-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 bg-ps-input dark:text-slate-100"
 />
 </div>
 </div>
 <div className="mb-3 flex flex-wrap gap-1.5">
 {PRICE_PRESETS.map((preset) => (
 <button
 key={preset.label}
 type="button"
 onClick={() => {
 setLocalMin(preset.priceMin)
 setLocalMax(preset.priceMax)
 }}
 className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
 priceMin === preset.priceMin && priceMax === preset.priceMax
 ? 'bg-emerald-500 text-white'
 : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300'
 }`}
 >
 {preset.label}
 </button>
 ))}
 </div>
 <div className="flex gap-2">
 <button type="button" onClick={reset} className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
 Reset
 </button>
 <button type="button" onClick={apply} className="flex-1 rounded-lg bg-emerald-600 py-2 text-sm font-bold text-white hover:bg-emerald-500">
 Done
 </button>
 </div>
        </div>
      </div>
    </DropdownPortal>
 </div>
 )
}

export default PriceRangeDropdown
