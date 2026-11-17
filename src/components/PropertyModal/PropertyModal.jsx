import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import CustomDropdown from '../ui/CustomDropdown'

const formatPrice = (price, purpose, priceFormatted, asBudget = false) => {
 let label = ''
 if (priceFormatted && String(priceFormatted).trim()) {
  label = String(priceFormatted).trim()
 } else if (price === null || price === undefined || isNaN(price) || price <= 0) {
  label = 'Price on Call'
 } else if (purpose === 'Rent') {
  label = `PKR ${price.toLocaleString()}/mo`
 } else if (price >= 10000000) {
  label = `PKR ${(price / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`
 } else if (price >= 100000) {
  label = `PKR ${(price / 100000).toFixed(0)} Lac`
 } else {
  label = `PKR ${price.toLocaleString()}`
 }
 label = label.replace(/^@\s*/, '').trim()
 if (!asBudget) return label
 if (!label || /on\s+call/i.test(label)) return 'Budget on Call'
 const amount = label
  .replace(/^(budget|demand|price|pkr)\s+/i, '')
  .replace(/^@\s*/, '')
  .trim()
 if (!amount) return 'Budget on Call'
 return `Budget ${amount}`
}

const formatDate = iso => {
 if (!iso) return ''
 try {
 return new Date(iso).toLocaleDateString('en-PK', {
 day: '2-digit',
 month: 'short',
 hour: '2-digit',
 minute: '2-digit',
 })
 } catch {
 return iso
 }
}

const formatListingStatus = (status) => (
 String(status || 'AVAILABLE')
 .toLowerCase()
 .replace(/_/g, ' ')
 .replace(/\b\w/g, (letter) => letter.toUpperCase())
)

const PropertyStatusSelect = ({ value, options, disabled, onChange, className = '' }) => (
 <div
 onClick={(event) => event.stopPropagation()}
 onMouseDown={(event) => event.stopPropagation()}
 className={className}
 >
 <CustomDropdown
 value={value || 'AVAILABLE'}
 options={options}
 disabled={disabled}
 onChange={onChange}
 formatOption={formatListingStatus}
 placeholder="Status"
 minMenuWidth={150}
 className="w-auto min-w-[7.5rem] [&>button]:h-8 [&>button]:rounded-lg [&>button]:px-2.5 [&>button]:text-[10px] [&>button]:font-bold"
 />
 </div>
)

const DetailIcon = ({ type, className = 'h-5 w-5' }) => {
 const paths = {
 home: <path strokeLinecap="round" strokeLinejoin="round" d="m3 11 9-8 9 8M5.5 9.5V21h13V9.5M9.5 21v-7h5v7" />,
 layers: <><path strokeLinecap="round" strokeLinejoin="round" d="m12 3 9 5-9 5-9-5 9-5Z" /><path strokeLinecap="round" strokeLinejoin="round" d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
 area: <><path strokeLinecap="round" strokeLinejoin="round" d="M5 4H3v5m16-5h2v5M5 20H3v-5m16 5h2v-5M8 8h8v8H8z" /><path strokeLinecap="round" strokeLinejoin="round" d="m8 8-2-2m10 2 2-2m-10 10-2 2m10-2 2 2" /></>,
 city: <path strokeLinecap="round" strokeLinejoin="round" d="M4 21h16M6 21V7h7v14m0-10h5v10M9 10h1m-1 3h1m-1 3h1m6-2h1m-1 3h1" />,
 pin: <><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Z" /><circle cx="12" cy="9" r="2" /></>,
 chart: <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10m5 10V6m5 14v-8m5 8V3M3 20h18m-1-15-6 6-4-3-6 5" />,
 phone: <path strokeLinecap="round" strokeLinejoin="round" d="M5 4h4l2 5-3 2a14 14 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2C9.7 21 3 14.3 3 6a2 2 0 0 1 2-2Z" />,
 calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" /></>,
 copy: <><rect x="8" y="8" width="11" height="12" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2" /></>,
 }
 return <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">{paths[type]}</svg>
}

const DetailCard = ({ icon, label, value, accent = false, className = '', size = 'md' }) => {
 const isLg = size === 'lg'
 const isSm = size === 'sm'
 return (
 <div className={`flex min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/80 dark:border-slate-700 ${isLg ? 'p-4' : isSm ? 'p-3' : 'p-3.5'} ${className}`}>
 <span className={`flex shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 ${isLg ? 'h-10 w-10' : 'h-8 w-8'}`}>
 <DetailIcon type={icon} className={isLg ? 'h-5 w-5' : 'h-4 w-4'} />
 </span>
 <div className="min-w-0 flex-1 overflow-hidden">
 <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">{label}</p>
 <p className={`mt-0.5 truncate font-bold ${isLg ? 'text-sm' : 'text-[13px]'} ${accent ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'}`} title={value}>{value}</p>
 </div>
 </div>
 )
}

// Center modal for property details — wide collage on desktop (no scroll), stacked on mobile
const getPrimaryComment = (comments) => {
 const list = Array.isArray(comments) ? comments : []
 for (let i = list.length - 1; i >= 0; i -= 1) {
 const text = String(list[i]?.comment || list[i]?.text || '').trim()
 if (text) return { ...list[i], comment: text }
 }
 return null
}

const PropertyModal = ({
 property,
 onClose,
 statusOptions,
 updatingStatusId,
 onRequestStatusChange,
 favorited = false,
 onToggleFavorite,
 onSaveComment,
 onDeleteComment,
 onRefreshComments,
 asBudget = false,
}) => {
 const [showFullMessage, setShowFullMessage] = useState(false)
 const [noteDraft, setNoteDraft] = useState('')
 const [editingNote, setEditingNote] = useState(false)
 const [savingNote, setSavingNote] = useState(false)
 const [deletingNote, setDeletingNote] = useState(false)
 const primaryComment = getPrimaryComment(property?.comments)

 useEffect(() => {
 setShowFullMessage(false)
 setNoteDraft('')
 setEditingNote(false)
 if (property?.id) onRefreshComments?.(property.id)
 // Refresh once per opened property; avoid depending on callback identity
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [property?.id])

 useEffect(() => {
 const handleKeyDown = (e) => {
 if (e.key !== 'Escape') return
 if (showFullMessage) setShowFullMessage(false)
 else onClose()
 }
 document.body.style.overflow = 'hidden'
 window.addEventListener('keydown', handleKeyDown)
 return () => {
 document.body.style.overflow = ''
 window.removeEventListener('keydown', handleKeyDown)
 }
 }, [onClose, showFullMessage])

 const rawMessage = property?.description || 'No raw message available'

 const copyText = (text) => {
 if (text) navigator.clipboard?.writeText(text)
 }

 const locationLabel = property
 ? `${property.location || ''}${property.city && !String(property.location || '').toLowerCase().includes(property.city.toLowerCase()) ? `, ${property.city}` : ''}`
 : ''

 return (
 <AnimatePresence>
 {property && (
 <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
 <motion.div
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 onClick={onClose}
 className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
 />
 <motion.div
 initial={{ opacity: 0, scale: 0.96, y: 12 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.96, y: 12 }}
 transition={{ type: 'spring', damping: 26, stiffness: 300 }}
 className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-ps bg-ps-surface shadow-2xl dark:border-slate-700 sm:max-h-[min(90vh,720px)] sm:rounded-2xl lg:max-h-none"
 onClick={(e) => e.stopPropagation()}
 >
 {/* Header + actions */}
 <div className="shrink-0 border-b border-slate-100 px-5 py-3.5 dark:border-slate-700 lg:px-6 lg:py-4">
 <div className="flex items-start justify-between gap-3">
 <div className="min-w-0 flex-1">
 <div className="mb-1.5 flex flex-wrap items-center gap-2">
 <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${property.purpose === 'Buy' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}`}>
 For {property.purpose}
 </span>
 <PropertyStatusSelect
 value={property.status || 'AVAILABLE'}
 options={statusOptions}
 disabled={updatingStatusId === property.id}
 onChange={(nextStatus) => {
 if (String(nextStatus).toUpperCase() === String(property.status || 'AVAILABLE').toUpperCase()) return
 onRequestStatusChange?.(property, nextStatus)
 }}
 />
 {primaryComment && !editingNote ? (
 <div className="flex min-w-0 flex-1 basis-[11rem] items-center gap-1.5 sm:max-w-xs">
 <span
 className="h-8 min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
 title={primaryComment.comment}
 >
 {primaryComment.comment}
 </span>
 <button
 type="button"
 aria-label="Edit note"
 disabled={!onSaveComment || deletingNote}
 onClick={() => {
 setNoteDraft(primaryComment.comment)
 setEditingNote(true)
 }}
 className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
 >
 <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
 <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 7.125L16.875 4.5" />
 </svg>
 </button>
 <button
 type="button"
 aria-label="Delete note"
 disabled={!onDeleteComment || deletingNote}
 onClick={async () => {
 if (!onDeleteComment || !primaryComment) return
 setDeletingNote(true)
 try {
 await onDeleteComment(primaryComment)
 setEditingNote(false)
 setNoteDraft('')
 } finally {
 setDeletingNote(false)
 }
 }}
 className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 disabled:opacity-50 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400"
 >
 {deletingNote ? (
 <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
 ) : (
 <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0V4.477c0-.75-.607-1.378-1.38-1.497a51.964 51.964 0 00-3.32 0c-.773.119-1.38.747-1.38 1.497V5.25m7.5 0a48.667 48.667 0 00-7.5 0" />
 </svg>
 )}
 </button>
 </div>
 ) : (
 <div className="flex min-w-0 flex-1 basis-[11rem] items-center gap-1.5 sm:max-w-xs">
 <input
 type="text"
 value={noteDraft}
 onChange={(e) => setNoteDraft(e.target.value)}
 placeholder="Private note…"
 disabled={savingNote || !onSaveComment}
 className="h-8 min-w-0 flex-1 rounded-lg border border-ps bg-ps-input px-2.5 text-xs text-slate-700 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
 onKeyDown={async (e) => {
 if (e.key === 'Escape' && editingNote) {
 e.preventDefault()
 setEditingNote(false)
 setNoteDraft('')
 return
 }
 if (e.key !== 'Enter' || savingNote || !noteDraft.trim() || !onSaveComment) return
 e.preventDefault()
 setSavingNote(true)
 try {
 await onSaveComment(noteDraft.trim(), primaryComment)
 setNoteDraft('')
 setEditingNote(false)
 } finally {
 setSavingNote(false)
 }
 }}
 />
 <button
 type="button"
 disabled={savingNote || !noteDraft.trim() || !onSaveComment}
 onClick={async () => {
 if (!onSaveComment || !noteDraft.trim()) return
 setSavingNote(true)
 try {
 await onSaveComment(noteDraft.trim(), primaryComment)
 setNoteDraft('')
 setEditingNote(false)
 } finally {
 setSavingNote(false)
 }
 }}
 className="h-8 shrink-0 rounded-lg bg-emerald-600 px-2.5 text-[10px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
 >
 {savingNote ? '…' : (primaryComment ? 'Save' : 'Add')}
 </button>
 {editingNote && (
 <button
 type="button"
 disabled={savingNote}
 onClick={() => {
 setEditingNote(false)
 setNoteDraft('')
 }}
 className="h-8 shrink-0 rounded-lg px-2 text-[10px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400"
 >
 Cancel
 </button>
 )}
 </div>
 )}
 </div>
 <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white lg:text-xl" title={property.title}>{property.title}</h2>
 <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
 <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Z" /></svg>
 <span className="truncate" title={locationLabel}>{locationLabel}</span>
 </p>
 {(property.chatName || property.chat_name || property.scrapedFrom) && (
 <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
 <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
 </svg>
 <span className="truncate" title={property.chatName || property.chat_name || property.scrapedFrom}>
 Group: {property.chatName || property.chat_name || property.scrapedFrom}
 </span>
 </p>
 )}
 </div>

 <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
 <button
 type="button"
 aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
 onClick={() => onToggleFavorite?.(property)}
 className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-sm transition active:scale-95 ${
 favorited
 ? 'border-rose-200 bg-rose-500 text-white shadow-rose-500/25'
 : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:text-rose-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
 }`}
 >
 <svg className="h-4 w-4" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
 </svg>
 </button>
 <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700" aria-label="Close">
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
 </button>
 </div>
 </div>
 </div>

 {/* Body — scroll on mobile only; desktop collage fits without scroll */}
 <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3.5 lg:overflow-hidden lg:px-6 lg:py-4">
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-12 lg:gap-2.5">
 {/* Compact price + top facts grid (sector sits in the right grid) */}
 <div className="col-span-2 flex min-w-0 flex-col justify-center overflow-hidden rounded-2xl bg-emerald-600 px-4 py-3.5 text-white lg:col-span-3 lg:row-span-2 lg:min-h-0 lg:py-4">
 <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-100">{asBudget ? 'Budget' : 'Demand Price'}</p>
 <p
 className="mt-2 break-words text-xl font-extrabold leading-snug tracking-tight lg:mt-3 lg:text-2xl"
 title={formatPrice(property.price, property.purpose, property.priceFormatted, asBudget)}
 >
 {formatPrice(property.price, property.purpose, property.priceFormatted, asBudget)}
 </p>
 </div>

 <DetailCard icon="home" label="Property Type" value={property.type || 'N/A'} size="sm" className="lg:col-span-3" />
 <DetailCard icon="layers" label="Sub-Type" value={property.subType || 'Standard'} size="sm" className="lg:col-span-3" />
 <DetailCard icon="area" label="Area / Size" value={property.area > 0 ? `${property.area} ${property.areaUnit}` : 'N/A'} accent size="sm" className="lg:col-span-3" />
 <DetailCard icon="city" label="City" value={property.city || 'N/A'} size="sm" className="lg:col-span-3" />
 <DetailCard icon="pin" label="Area / Sector" value={property.location || 'N/A'} size="sm" className="col-span-2 lg:col-span-6" />

 {/* Meta */}
 <div className="col-span-2 flex flex-col justify-center gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 dark:border-slate-700 lg:col-span-12">
 <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
 <div className="flex min-w-0 items-center justify-between gap-2 text-sm sm:block">
 <span className="text-[11px] text-slate-500">Phone</span>
 <button type="button" onClick={() => copyText(property.phone)} className="flex max-w-full min-w-0 items-center gap-1.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
 <span className="truncate" title={property.phone || 'Not available'}>{property.phone || 'Not available'}</span>
 {property.phone && <DetailIcon type="copy" className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
 </button>
 </div>
 <div className="flex items-center justify-between gap-2 text-sm sm:block">
 <span className="text-[11px] text-slate-500">Scraped At</span>
 <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{formatDate(property.scrapedAt)}</p>
 </div>
 <div className="flex items-center justify-between gap-2 text-sm sm:block">
 <span className="text-[11px] text-slate-500">Scraped ID</span>
 <p className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">{property.whatsappMessageId || '—'}</p>
 </div>
 <div className="flex items-center justify-between gap-2 text-sm sm:block">
 <span className="text-[11px] text-slate-500">Source</span>
 <p className="text-xs font-semibold wa-label">WhatsApp</p>
 </div>
 </div>
 </div>

 {/* Summary + message preview */}
 {property.summary && (
 <div className="col-span-2 rounded-2xl border border-slate-200 bg-ps-input/50 p-3.5 dark:border-slate-700 lg:col-span-5">
 <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Summary</p>
 <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 lg:line-clamp-3">{property.summary}</p>
 </div>
 )}

 <div className={`col-span-2 rounded-2xl border border-slate-200 bg-ps-input/50 p-3.5 dark:border-slate-700 ${property.summary ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
 <div className="mb-1 flex items-center justify-between gap-2">
 <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Original WhatsApp Message</p>
 <button
 type="button"
 onClick={() => setShowFullMessage(true)}
 className="shrink-0 text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline dark:text-emerald-400"
 >
 Full message
 </button>
 </div>
 <p className="line-clamp-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
 {rawMessage}
 </p>
 </div>

 </div>
 </div>

 {/* Nested full-message modal */}
 <AnimatePresence>
 {showFullMessage && (
 <div className="absolute inset-0 z-20 flex items-center justify-center p-4 sm:p-6">
 <motion.div
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 onClick={() => setShowFullMessage(false)}
 className="absolute inset-0 rounded-2xl bg-slate-900/40 backdrop-blur-[2px]"
 />
 <motion.div
 initial={{ opacity: 0, scale: 0.97, y: 8 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.97, y: 8 }}
 transition={{ type: 'spring', damping: 26, stiffness: 320 }}
 className="relative z-10 flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-ps-surface shadow-2xl dark:border-slate-600"
 onClick={(e) => e.stopPropagation()}
 >
 <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700">
 <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Full WhatsApp Message</p>
 <button
 type="button"
 onClick={() => setShowFullMessage(false)}
 className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
 aria-label="Close full message"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
 </button>
 </div>
 <div className="overflow-y-auto px-4 py-4">
 <p className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 sm:text-sm">
 {rawMessage}
 </p>
 </div>
 <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-700">
 <button
 type="button"
 onClick={() => { copyText(rawMessage); }}
 className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
 >
 <DetailIcon type="copy" className="h-3.5 w-3.5" />
 Copy message
 </button>
 </div>
 </motion.div>
 </div>
 )}
 </AnimatePresence>
 </motion.div>
 </div>
 )}
 </AnimatePresence>
 )
}


export default PropertyModal
