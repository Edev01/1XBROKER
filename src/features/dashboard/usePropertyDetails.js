import { useCallback, useEffect, useState } from 'react'
import { favoritesApi, propertyCommentsApi, propertyFeedbackApi } from '../../api'
import { applyPropertySync, publishPropertyPatch, subscribePropertySync } from '../../utils/propertySync'

/**
 * Details dialog for a short list of properties: favourite, status and private note.
 * Changes are published, so Search and Favourites stay in step.
 */
export const usePropertyDetails = (source, setToast) => {
  const [opened, setOpened] = useState(null)
  const selectedId = opened?.id ?? null
  const [notes, setNotes] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [updatingStatusId, setUpdatingStatusId] = useState(null)
  const [, refresh] = useState(0)

  useEffect(() => subscribePropertySync(() => refresh((n) => n + 1)), [])

  const current = (p) => applyPropertySync(notes[p.id] ? { ...p, comments: notes[p.id] } : p)
  const items = (source || []).map(current)
  // A new search can replace the list while the dialog is open. The dialog keeps its listing.
  const selected = opened ? items.find((p) => p.id === opened.id) || current(opened) : null

  const toggleFavourite = async (property) => {
    if (busyId) return
    const before = Boolean(property.isFavourite)
    const publish = (isFavourite) => publishPropertyPatch(property.id, {
      isFavourite, property: isFavourite ? { ...property, isFavourite: true } : undefined,
    })
    setBusyId(property.id)
    publish(!before)
    try {
      const res = await favoritesApi.toggle(property.id)
      const now = Boolean(res?.data?.isFavourite ?? res?.data?.is_favourite ?? !before)
      if (now === before) publish(now)
    } catch (err) {
      publish(before)
      setToast({ type: 'error', message: err.message || 'Favourite was not changed' })
    } finally {
      setBusyId(null)
    }
  }

  const changeStatus = async (property, status) => {
    const before = String(property.status || 'AVAILABLE').toUpperCase()
    if (!status || updatingStatusId || before === String(status).toUpperCase()) return
    setUpdatingStatusId(property.id)
    publishPropertyPatch(property.id, { status })
    try {
      await propertyFeedbackApi.submitStatusFeedback(property.id, { status, feedback: '' })
      setToast({ type: 'success', message: 'Status updated' })
    } catch (err) {
      publishPropertyPatch(property.id, { status: before })
      setToast({ type: 'error', message: err.message || 'Status was not changed' })
    } finally {
      setUpdatingStatusId(null)
    }
  }

  const refreshNotes = useCallback(async (id) => {
    if (!id) return
    try {
      const comments = (await propertyCommentsApi.list(id))?.data?.comments
      if (Array.isArray(comments)) setNotes((prev) => ({ ...prev, [id]: comments.slice(0, 1) }))
    } catch { /* the dialog still works without the note */ }
  }, [])

  const saveNote = async (text, existing) => {
    const comment = String(text || '').trim()
    if (!selectedId || !comment) return
    if (existing?.id) await propertyCommentsApi.update(selectedId, existing.id, comment)
    else await propertyCommentsApi.add(selectedId, comment)
    setNotes((prev) => ({ ...prev, [selectedId]: [{ ...existing, comment, createdAt: existing?.createdAt || new Date().toISOString() }] }))
    await refreshNotes(selectedId)
  }

  const deleteNote = async (existing) => {
    if (!selectedId || !existing?.id) return
    await propertyCommentsApi.remove(selectedId, existing.id)
    setNotes((prev) => ({ ...prev, [selectedId]: [] }))
  }

  return {
    items,
    selected,
    open: setOpened,
    close: () => setOpened(null),
    updatingStatusId,
    toggleFavourite,
    changeStatus,
    refreshNotes,
    saveNote,
    deleteNote,
  }
}
