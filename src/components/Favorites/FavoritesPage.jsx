import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Heart, Search } from 'lucide-react'
import PropertyModal from '../PropertyModal/PropertyModal'
import PropertyCard, { PropertyGrid, PropertyGridSkeleton } from '../PropertyCard/PropertyCard'
import { Button, Card, EmptyState, Notice, Page, PageBar, PageHeader } from '../ui'
import { DURATION, EASE } from '../../lib/motion'
import {
  PROPERTY_STATUS_SELECTABLE,
  favoritesApi,
  propertyFeedbackApi,
  propertyCommentsApi,
} from '../../api'
import { mapApiPropertyCard } from '../../utils/favorites'
import { publishPropertyPatch, subscribePropertySync, syncPropertiesFromApi } from '../../utils/propertySync'

const FavoritesPage = ({ user, visible, setToast, onLoaded }) => {
  const navigate = useNavigate()
  const [favorites, setFavorites] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [statusOptions] = useState(PROPERTY_STATUS_SELECTABLE)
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

  // This page stays loaded in the background, so an earlier failure is tried again when it is opened
  const wasVisible = useRef(visible)
  useEffect(() => {
    const opened = visible && !wasVisible.current
    wasVisible.current = visible
    if (opened && error) loadFavorites()
  }, [visible, error, loadFavorites])

  // The dashboard shows these. Null until the list has loaded.
  useEffect(() => {
    onLoaded?.(loading ? null : error ? { failed: true } : { total, items: favorites })
  }, [onLoaded, loading, error, total, favorites])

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
            const card = { favouritedAt: new Date().toISOString(), ...patch.property, id: patch.property.id ?? patch.propertyId, isFavourite: true }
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

  return (
    <Page
      wide
      header={<PageHeader overlap icon={Heart} title="Favourites" description="Listings you save with the heart are kept here." />}
    >
      {!loading && !error && favorites.length ? (
        <PageBar className="mb-8 !max-w-xl">
          <p className="px-4 text-base"><span className="font-semibold">{total.toLocaleString('en-US')}</span> saved listing{total === 1 ? '' : 's'}</p>
          <Button icon={Search} className="!h-11 !rounded-full max-sm:w-full" onClick={() => navigate('/search')}>Find more</Button>
        </PageBar>
      ) : null}

      {loading ? <PropertyGridSkeleton count={4} /> : error ? (
        <Notice tone="danger" title="Favourites could not be loaded" action={<Button size="sm" variant="secondary" onClick={loadFavorites}>Try again</Button>}>{error}</Notice>
      ) : !favorites.length ? (
        <Card className="mx-auto max-w-4xl shadow-xl">
          <EmptyState
            icon={Heart}
            title="No favourites yet"
            description="Search for a property and press the heart to save it."
            action={<Button onClick={() => navigate('/search')}>Search properties</Button>}
          />
        </Card>
      ) : (
        <PropertyGrid>
          <AnimatePresence initial={false}>
            {favorites.map((p, index) => (
              <motion.div key={p.id} layout="position" exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: DURATION.base, ease: EASE }}>
                <PropertyCard p={p} order={index} favorited={Boolean(p.isFavourite)} onSelect={setSelected} onToggleFavorite={handleToggle} />
              </motion.div>
            ))}
          </AnimatePresence>
        </PropertyGrid>
      )}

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
    </Page>
  )
}

export default FavoritesPage
