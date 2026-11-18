import { useEffect, useRef, useState } from 'react'
import DropdownPortal from './DropdownPortal'

const Chevron = ({ open }) => (
 <svg className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
 </svg>
)

const CustomDropdown = ({
 label,
 value,
 options = [],
 onChange,
 formatOption = (o) => o,
 disabled = false,
 className = '',
 placeholder = 'Select',
 leadingIcon = null,
 minMenuWidth = 0,
 buttonClassName = '',
}) => {
 const [open, setOpen] = useState(false)
 const ref = useRef(null)
 const menuRef = useRef(null)

 useEffect(() => {
 const handleClick = (e) => {
 if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
 setOpen(false)
 }
 document.addEventListener('mousedown', handleClick)
 return () => document.removeEventListener('mousedown', handleClick)
 }, [])

 const hasValue = value !== null && value !== undefined && value !== ''
 const display = hasValue ? formatOption(value) : placeholder

 return (
 <div ref={ref} className={`relative min-w-0 ${className}`}>
 {label && (
 <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
 {label}
 </span>
 )}
 <button
 type="button"
 disabled={disabled}
 onClick={() => !disabled && setOpen((v) => !v)}
 className={`flex h-11 w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 text-left text-sm font-medium transition hover:border-slate-300 disabled:cursor-wait disabled:opacity-60 dark:border-slate-600 dark:bg-zinc-950 dark:hover:border-slate-500 ${hasValue ? 'text-slate-700 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'} ${buttonClassName}`}
 >
    <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
      {!hasValue && leadingIcon && <span className="shrink-0 text-slate-400 dark:text-slate-500">{leadingIcon}</span>}
      <span className="truncate">{display}</span>
    </span>
 <Chevron open={open} />
 </button>
    <DropdownPortal anchorRef={ref} menuRef={menuRef} open={open} minWidth={minMenuWidth}>
      <div
        className="flex flex-col overflow-hidden rounded-xl border border-ps bg-ps-surface shadow-xl dark:border-slate-600"
        style={{ maxHeight: 'var(--dropdown-max-h, 200px)' }}
      >
        <div className="min-h-0 overflow-y-auto overscroll-contain py-1">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(option)
                setOpen(false)
              }}
              className={`w-full whitespace-nowrap px-3 py-2 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-slate-700/60 ${
                value === option
                  ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {formatOption(option)}
            </button>
          ))}
        </div>
      </div>
    </DropdownPortal>
 </div>
 )
}

export default CustomDropdown
