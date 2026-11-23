import { useCallback, useEffect, useState } from 'react'
import PropertyModal from '../PropertyModal/PropertyModal'
import { CardSkeleton } from '../Skeleton/Skeleton'
import {
  propertyApi,
  PROPERTY_STATUS_ENUM,
  favoritesApi,
  propertyFeedbackApi,
  propertyCommentsApi,
} from '../../api'
import { mapApiPropertyCard } from '../../utils/favorites'
import { publishPropertyPatch, subscribePropertySync, syncPropertiesFromApi } from '../../utils/propertySync'

const formatPrice = (price, purpose, priceFormatted) => {
  if (priceFormatted) return priceFormatted
  if (purpose === 'Rent' && price) return `PKR ${Number(price).toLocaleString()}/mo`
  if (!price && price !== 0) return 'Price on request'
  if (price >= 10000000) return `PKR ${(price / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`
  if (price >= 100000) return `PKR ${(price / 100000).toFixed(0)} Lac`
  return `PKR ${Number(price).toLocaleString()}`
}

const SOLD_RIBBON_TEXT = 'Sold · Sold · Sold · Sold · Sold · Sold · '

const FavoriteCard = ({ p, favorited, onSelect, onToggleFavorite }) => {
  const status = String(p.status || '').toUpperCase()
  const isSold = status === 'SOLD'
  const isOnHold = status === 'ON_HOLD'

  return (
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
            : 'border-white/80 bg-white/95 text-slate-500 hover:border-rose-200 hover:text-rose-500 dark:border-slate-600 dark:bg-slate-800/95 dark:text-slate-300'
        }`}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
      </button>

      {isSold ? (
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-xl [contain:paint]">
          <div className="absolute left-1/2 top-1/2 w-[165%] -translate-x-1/2 -translate-y-1/2 -rotate-[35deg]">
            <div className="overflow-hidden border-y-[3px] border-white/70 bg-red-600/45 py-2 shadow-md">
              <p className="whitespace-nowrap px-3 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-white">
                {SOLD_RIBBON_TEXT}
              </p>
            </div>
          </div>
        </div>
      ) : isOnHold ? (
        <div className="pointer-events-none absolute -right-9 top-4 z-10 w-36 rotate-45 bg-orange-600 py-1 text-center text-[10px] font-bold uppercase tracking-wide text-white shadow-sm dark:bg-orange-600">
          On Hold
        </div>
      ) : (
        <div
          className={`pointer-events-none absolute -right-9 top-4 z-10 w-36 rotate-45 py-1 text-center text-[10px] font-bold uppercase tracking-wide shadow-sm ${
            p.purpose === 'Buy'
              ? 'bg-blue-600 text-white dark:bg-blue-500'
              : 'bg-amber-400 text-amber-950 dark:bg-amber-400 dark:text-amber-950'
          }`}
        >
          For {p.purpose}
        </div>
      )}

      <div className="flex h-24 flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/50">
        {(p.seqInChat !== null && p.seqInChat !== undefined && p.seqInChat !== '') && (
          <span className="absolute left-2 top-2 z-10 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white dark:bg-black/70">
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
        <h3 className="mb-1 line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-emerald-600 dark:text-slate-100 dark:group-hover:text-emerald-400">
          {p.title}
        </h3>
        <p className="mb-2 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
          <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Z" />
          </svg>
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
        {(() => {
          const note = String(p.comments?.[0]?.comment || p.comments?.[0]?.text || '').trim()
          if (!note) return null
          return (
            <p
              className="mb-2 line-clamp-2 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-1.5 text-[11px] leading-snug text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
              title={note}
            >
              {note}
            </p>
          )
        })()}
        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 pr-10 dark:border-slate-700">
          {p.phone ? (
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{p.phone}</span>
          ) : (
            <span className="text-xs text-slate-400">No contact</span>
          )}
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">View Details</span>
        </div>
      </div>
    </div>
  )
}

const FavoritesPage = ({ user, setToast }) => {
  const [favorites, setFavorites] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [statusOptions, setStatusOptions] = useState(PROPERTY_STATUS_ENUM)
  const [updatingStatusId, setUpdatingStatusId] = useState(null)
  const [togglingId, setTogglingId] = useState(null)

  const loadFavorites = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await favoritesApi.list({ limit: 200, offset: 0 })
      const rows = res?.data?.favourites || res?.data?.favorites || []
      const mapped = syncPropertiesFromApi(
        rows.map((row, i) => mapApiPropertyCard({ ...row, isFavourite: true }, i)).filter(Boolean)
          .map((p) => ({ ...p, isFavourite: true }))
      )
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

  // Live sync from Search Properties (status + favourite toggles)
  useEffect(() => {
    return subscribePropertySync((patch) => {
      if (!patch?.propertyId) return
      const id = String(patch.propertyId)

      if (typeof patch.isFavourite === 'boolean' && !patch.isFavourite) {
        setFavorites((prev) => {
          const next = prev.filter((f) => String(f.id) !== id)
          if (next.length !== prev.length) setTotal(next.length)
          return next
        })
        setSelected((prev) => (prev && String(prev.id) === id ? null : prev))
        return
      }

      if (typeof patch.isFavourite === 'boolean' && patch.isFavourite) {
        setFavorites((prev) => {
          const exists = prev.some((f) => String(f.id) === id)
          if (exists) {
            return prev.map((f) => (
              String(f.id) === id
                ? { ...f, isFavourite: true, ...(patch.status != null ? { status: patch.status } : {}) }
                : f
            ))
          }
          if (patch.property) {
            const card = { ...patch.property, id: patch.property.id ?? patch.propertyId, isFavourite: true }
            setTotal((t) => t + 1)
            return [card, ...prev]
          }
          return prev
        })
      }

      if (patch.status != null) {
        setFavorites((prev) => prev.map((f) => (
          String(f.id) === id ? { ...f, status: patch.status } : f
        )))
        setSelected((prev) => (
          prev && String(prev.id) === id ? { ...prev, status: patch.status } : prev
        ))
      }
    })
  }, [])

  const applyComments = useCallback((propertyId, comments) => {
    setSelected((prev) => (prev?.id === propertyId ? { ...prev, comments } : prev))
    setFavorites((prev) => prev.map((f) => (f.id === propertyId ? { ...f, comments } : f)))
  }, [])

  const handleRefreshComments = useCallback(async (propertyId) => {
    if (!propertyId) return
    try {
      const listed = await propertyCommentsApi.list(propertyId)
      const comments = listed?.data?.comments
      if (Array.isArray(comments)) applyComments(propertyId, comments.slice(0, 1))
    } catch (_) { /* optional */ }
  }, [applyComments])

  const handleSaveComment = useCallback(async (text, existingComment = null) => {
    const propertyId = selected?.id
    const note = String(text || '').trim()
    if (!propertyId || !note) return
    const commentId = existingComment?.id
    if (commentId) {
      await propertyCommentsApi.update(propertyId, commentId, note)
    } else {
      await propertyCommentsApi.add(propertyId, note)
    }
    try {
      const listed = await propertyCommentsApi.list(propertyId)
      const comments = listed?.data?.comments
      if (Array.isArray(comments) && comments.length) {
        applyComments(propertyId, comments.slice(0, 1))
        return
      }
    } catch (_) { /* fall through */ }
    applyComments(propertyId, [{
      id: commentId || undefined,
      comment: note,
      createdAt: existingComment?.createdAt || new Date().toISOString(),
    }])
  }, [selected?.id, applyComments])

  const handleDeleteComment = useCallback(async (existingComment = null) => {
    const propertyId = selected?.id
    const commentId = existingComment?.id
    if (!propertyId || !commentId) return
    await propertyCommentsApi.remove(propertyId, commentId)
    applyComments(propertyId, [])
  }, [selected?.id, applyComments])

  const handleToggle = useCallback(async (property) => {
    if (!property?.id || togglingId === property.id) return
    setTogglingId(property.id)
    const previous = Boolean(property.isFavourite)
    try {
      const res = await favoritesApi.toggle(property.id)
      const stillFav = Boolean(res?.data?.isFavourite ?? res?.data?.is_favourite)
      publishPropertyPatch(property.id, {
        isFavourite: stillFav,
        property: stillFav ? { ...property, isFavourite: true } : undefined,
      })
      if (!stillFav) {
        setFavorites((prev) => prev.filter((f) => String(f.id) !== String(property.id)))
        setTotal((t) => Math.max(0, t - 1))
        if (selected && String(selected.id) === String(property.id)) setSelected(null)
        setToast?.({ type: 'info', message: 'Removed from favourites' })
      } else {
        setFavorites((prev) => prev.map((f) => (
          String(f.id) === String(property.id) ? { ...f, isFavourite: true } : f
        )))
        setToast?.({ type: 'success', message: 'Added to favourites' })
      }
    } catch (err) {
      publishPropertyPatch(property.id, {
        isFavourite: previous,
        property: previous ? { ...property, isFavourite: true } : undefined,
      })
      setToast?.({ type: 'error', message: err.message || 'Favourite update failed' })
    } finally {
      setTogglingId(null)
    }
  }, [togglingId, selected, setToast])

  const handleRequestStatusChange = async (property, nextStatus) => {
    if (!property?.id || !nextStatus || updatingStatusId === property.id) return
    if (String(property.status || '').toUpperCase() === String(nextStatus).toUpperCase()) return

    const propertyId = property.id
    const previousStatus = property.status || 'AVAILABLE'

    setUpdatingStatusId(propertyId)
    setSelected((prev) => (prev && String(prev.id) === String(propertyId) ? { ...prev, status: nextStatus } : prev))
    setFavorites((prev) => prev.map((f) => (
      String(f.id) === String(propertyId) ? { ...f, status: nextStatus } : f
    )))
    publishPropertyPatch(propertyId, { status: nextStatus })

    try {
      await propertyFeedbackApi.submitStatusFeedback(propertyId, {
        status: nextStatus,
        feedback: '',
      })
      setToast?.({ type: 'success', message: 'Status updated' })
    } catch (err) {
      setSelected((prev) => (prev && String(prev.id) === String(propertyId) ? { ...prev, status: previousStatus } : prev))
      setFavorites((prev) => prev.map((f) => (
        String(f.id) === String(propertyId) ? { ...f, status: previousStatus } : f
      )))
      publishPropertyPatch(propertyId, { status: previousStatus })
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
        <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 sm:text-2xl">Favorites</h1>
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

      <PropertyModal
        property={selected}
        onClose={() => setSelected(null)}
        statusOptions={statusOptions}
        updatingStatusId={updatingStatusId}
        onRequestStatusChange={handleRequestStatusChange}
        favorited={Boolean(selected?.isFavourite)}
        onToggleFavorite={handleToggle}
        onSaveComment={handleSaveComment}
        onDeleteComment={handleDeleteComment}
        onRefreshComments={handleRefreshComments}
      />
    </div>
  )
}

export default FavoritesPage
