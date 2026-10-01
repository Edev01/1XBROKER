import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import CustomDropdown from '../ui/CustomDropdown'
import StatusFeedbackModal from '../StatusFeedbackModal/StatusFeedbackModal'
import { CardSkeleton } from '../Skeleton/Skeleton'
import {
  propertyApi,
  PROPERTY_STATUS_ENUM,
  favoritesApi,
  propertyFeedbackApi,
  propertyCommentsApi,
} from '../../api'
import { mapApiPropertyCard } from '../../utils/favorites'

const formatListingStatus = (status) =>
  String(status || 'AVAILABLE')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase())

const formatPrice = (price, purpose, priceFormatted) => {
  if (priceFormatted) return priceFormatted
  if (purpose === 'Rent' && price) return `PKR ${Number(price).toLocaleString()}/mo`
  if (!price && price !== 0) return 'Price on request'
  if (price >= 10000000) return `PKR ${(price / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`
  if (price >= 100000) return `PKR ${(price / 100000).toFixed(0)} Lac`
  return `PKR ${Number(price).toLocaleString()}`
}

const FavoriteCard = ({ p, favorited, onSelect, onToggleFavorite }) => (
  <div
    onClick={() => onSelect(p)}
    className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-ps bg-ps-surface shadow-sm transition-[border-color,box-shadow] hover:border-emerald-300 hover:shadow-md dark:border-slate-700 dark:hover:border-emerald-600"
  >
    <button
      type="button"
      aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
      onClick={(e) => {
        e.stopPropagation()
        onToggleFavorite?.(p)
      }}
      className={`absolute bottom-3 right-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border shadow-md backdrop-blur-sm transition active:scale-95 ${
        favorited
          ? 'border-rose-200 bg-rose-500 text-white shadow-rose-500/30'
          : 'border-white/80 bg-white/95 text-slate-500 hover:border-rose-200 hover:text-rose-500 dark:border-slate-600 dark:bg-slate-800/95'
      }`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    </button>

    <div className="flex h-24 flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/50">
      {p.seqInChat != null && p.seqInChat !== '' && (
        <span className="absolute left-2 top-2 z-10 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
          #{p.seqInChat}
        </span>
      )}
      <svg className="h-9 w-9 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="m3 11 9-8 9 8M5.5 9.5V21h13V9.5M9.5 21v-6h5v6" />
      </svg>
      <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {p.type || p.subType || 'Property'}
      </span>
    </div>

    <div className="flex flex-1 flex-col p-3.5">
      <h3 className="mb-1 line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-emerald-600 dark:text-slate-100">
        {p.title}
      </h3>
      <p className="mb-2 truncate text-xs text-slate-500 dark:text-slate-400">
        {p.location}{p.city ? `, ${p.city}` : ''}
      </p>
      <p className="mb-2 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
        {formatPrice(p.price, p.purpose, p.priceFormatted)}
      </p>
      <div className="mb-3 flex flex-wrap gap-1">
        {p.subType && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            {p.subType}
          </span>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 pr-10 dark:border-slate-700">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{p.phone || 'No contact'}</span>
        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">View Details</span>
      </div>
    </div>
  </div>
)

const FavoritesPage = ({ user, setToast }) => {
  const [favorites, setFavorites] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [statusOptions, setStatusOptions] = useState(PROPERTY_STATUS_ENUM)
  const [updatingStatusId, setUpdatingStatusId] = useState(null)
  const [statusFeedback, setStatusFeedback] = useState(null)
  const [togglingId, setTogglingId] = useState(null)

  const loadFavorites = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await favoritesApi.list({ limit: 200, offset: 0 })
      const rows = res?.data?.favourites || res?.data?.favorites || []
      const mapped = rows.map((row, i) => mapApiPropertyCard({ ...row, isFavourite: true }, i)).filter(Boolean)
      setFavorites(mapped)
      setTotal(res?.data?.total ?? mapped.length)
    } catch (err) {
      setFavorites([])
      setTotal(0)
      setError(err.message || 'Failed to load favourites')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFavorites()
  }, [loadFavorites, user?.id])

  useEffect(() => {
    let active = true
    propertyApi.getStatuses()
      .then((response) => {
        const statuses = response?.data?.statuses || response?.statuses
        if (active && Array.isArray(statuses) && statuses.length > 0) {
          setStatusOptions([...new Set(statuses.map((s) => String(s).trim().toUpperCase()).filter(Boolean))])
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const handleToggle = useCallback(async (property) => {
    if (!property?.id || togglingId === property.id) return
    setTogglingId(property.id)
    try {
      const res = await favoritesApi.toggle(property.id)
      const stillFav = Boolean(res?.data?.isFavourite ?? res?.data?.is_favourite)
      if (!stillFav) {
        setFavorites((prev) => prev.filter((f) => f.id !== property.id))
        setTotal((t) => Math.max(0, t - 1))
        if (selected?.id === property.id) setSelected(null)
        setToast?.({ type: 'info', message: 'Removed from favourites' })
      } else {
        setFavorites((prev) => prev.map((f) => (f.id === property.id ? { ...f, isFavourite: true } : f)))
        setToast?.({ type: 'success', message: 'Added to favourites' })
      }
    } catch (err) {
      setToast?.({ type: 'error', message: err.message || 'Favourite update failed' })
    } finally {
      setTogglingId(null)
    }
  }, [togglingId, selected?.id, setToast])

  const handleSubmitStatusFeedback = async (feedbackText) => {
    const pending = statusFeedback
    if (!pending?.property?.id || !pending.nextStatus) return
    const propertyId = pending.property.id
    const nextStatus = pending.nextStatus
    const previousStatus = pending.property.status || 'AVAILABLE'

    setStatusFeedback(null)
    setUpdatingStatusId(propertyId)
    setSelected((prev) => (prev?.id === propertyId ? { ...prev, status: nextStatus } : prev))
    setFavorites((prev) => prev.map((f) => (f.id === propertyId ? { ...f, status: nextStatus } : f)))

    try {
      await propertyFeedbackApi.submitStatusFeedback(propertyId, {
        status: nextStatus,
        feedback: feedbackText,
      })
      const note = String(feedbackText || '').trim()
      if (note) {
        const previousComments = pending.property.comments || []
        const optimisticComments = [
          ...(Array.isArray(previousComments) ? previousComments : []),
          { comment: note, createdAt: new Date().toISOString() },
        ]
        setSelected((prev) => (prev?.id === propertyId ? { ...prev, comments: optimisticComments } : prev))
        setFavorites((prev) => prev.map((f) => (f.id === propertyId ? { ...f, comments: optimisticComments } : f)))
        try {
          const listed = await propertyCommentsApi.list(propertyId)
          const comments = listed?.data?.comments
          if (Array.isArray(comments)) {
            setSelected((prev) => (prev?.id === propertyId ? { ...prev, comments } : prev))
            setFavorites((prev) => prev.map((f) => (f.id === propertyId ? { ...f, comments } : f)))
          }
        } catch (_) { /* keep optimistic note */ }
      }
      setToast?.({ type: 'success', message: 'Status updated' })
    } catch (err) {
      setSelected((prev) => (prev?.id === propertyId ? { ...prev, status: previousStatus } : prev))
      setFavorites((prev) => prev.map((f) => (f.id === propertyId ? { ...f, status: previousStatus } : f)))
      setToast?.({ type: 'error', message: err.message || 'Failed to update status' })
    } finally {
      setUpdatingStatusId(null)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[...Array(4)].map((_, i) => <CardSkeleton key={i} />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center p-6 text-center">
        <p className="font-bold text-rose-600">{error}</p>
        <button type="button" onClick={loadFavorites} className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
          Retry
        </button>
      </div>
    )
  }

  if (!favorites.length) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40">
          <svg className="h-7 w-7 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </div>
        <p className="font-bold text-slate-700 dark:text-slate-200">No favourites yet</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500">
          Open Search Properties, tap the heart on any listing, and it will show up here.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-5">
      <div className="mb-4">
        <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 sm:text-2xl">Favorites</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          <span className="font-bold text-slate-700 dark:text-slate-300">{total}</span> saved listing{total === 1 ? '' : 's'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {favorites.map((p) => (
          <FavoriteCard
            key={p.id}
            p={p}
            favorited={Boolean(p.isFavourite)}
            onSelect={setSelected}
            onToggleFavorite={handleToggle}
          />
        ))}
      </div>

      <AnimatePresence>
        {selected && (
          <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12 }}
              className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-ps bg-ps-surface p-5 shadow-2xl dark:border-slate-700 sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <CustomDropdown
                      value={selected.status || 'AVAILABLE'}
                      options={statusOptions}
                      disabled={updatingStatusId === selected.id}
                      onChange={(nextStatus) => {
                        if (String(nextStatus).toUpperCase() === String(selected.status || 'AVAILABLE').toUpperCase()) return
                        setStatusFeedback({ property: selected, nextStatus })
                      }}
                      formatOption={formatListingStatus}
                      minMenuWidth={150}
                      className="w-auto min-w-[7.5rem] [&>button]:h-8 [&>button]:rounded-lg [&>button]:px-2.5 [&>button]:text-[10px] [&>button]:font-bold"
                    />
                    {(() => {
                      const notes = Array.isArray(selected.comments) ? selected.comments : []
                      const latest = notes.length
                        ? String(notes[notes.length - 1]?.comment || notes[notes.length - 1]?.text || '').trim()
                        : ''
                      if (!latest) return null
                      return (
                        <span
                          className="min-w-0 max-w-[min(100%,16rem)] truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          title={latest}
                        >
                          {latest}
                        </span>
                      )
                    })()}
                    <button
                      type="button"
                      onClick={() => handleToggle(selected)}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                        selected.isFavourite
                          ? 'border-rose-200 bg-rose-500 text-white'
                          : 'border-slate-200 text-slate-500'
                      }`}
                      aria-label="Toggle favourite"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill={selected.isFavourite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                    </button>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{selected.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">{selected.location}{selected.city ? `, ${selected.city}` : ''}</p>
                </div>
                <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Close">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </div>
              <p className="text-xl font-extrabold text-emerald-600">{formatPrice(selected.price, selected.purpose, selected.priceFormatted)}</p>
              {selected.phone && <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{selected.phone}</p>}
              {(selected.comments || []).length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Your notes</p>
                  {selected.comments.map((c) => (
                    <p key={c.id || c.comment} className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {c.comment}
                    </p>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <StatusFeedbackModal
        open={Boolean(statusFeedback)}
        property={statusFeedback?.property}
        nextStatus={statusFeedback?.nextStatus}
        submitting={Boolean(updatingStatusId)}
        onCancel={() => !updatingStatusId && setStatusFeedback(null)}
        onSubmit={handleSubmitStatusFeedback}
      />
    </div>
  )
}

export default FavoritesPage
