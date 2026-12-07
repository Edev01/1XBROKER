import { useState, useRef, useEffect } from 'react'

const InfoTooltip = ({ content }) => {
 const [open, setOpen] = useState(false)
 const ref = useRef(null)

 useEffect(() => {
 const handleClick = (e) => {
 if (ref.current && !ref.current.contains(e.target)) setOpen(false)
 }
 document.addEventListener('mousedown', handleClick)
 return () => document.removeEventListener('mousedown', handleClick)
 }, [])

 return (
 <div ref={ref} className="relative inline-flex">
 <button
 type="button"
 onMouseEnter={() => setOpen(true)}
 onMouseLeave={() => setOpen(false)}
 onClick={() => setOpen((v) => !v)}
 className="flex h-7 w-7 items-center justify-center rounded-full border border-ps bg-ps-surface text-xs font-bold text-muted transition hover:border-brand-300 hover:text-link dark:border-slate-600 dark:text-slate-400 dark:hover:border-brand-600 dark:hover:text-brand-400"
 aria-label="More information"
 >
 ?
 </button>
 {open && (
 <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-ps bg-ps-surface p-3.5 text-xs leading-relaxed text-muted shadow-lg dark:border-slate-600 dark:text-slate-300">
 {content}
 </div>
 )}
 </div>
 )
}

export default InfoTooltip
