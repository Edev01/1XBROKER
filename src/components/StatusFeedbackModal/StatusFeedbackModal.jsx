import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const formatStatus = (status) =>
  String(status || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase())

/**
 * Opens when listing status changes — collect feedback, then submit.
 * statusApi / feedbackApi wiring stays in the parent (room for real endpoints).
 */
const StatusFeedbackModal = ({
  open,
  property,
  nextStatus,
  submitting = false,
  onCancel,
  onSubmit,
}) => {
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    if (open) setFeedback('')
  }, [open, nextStatus, property?.id])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onCancel?.()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, submitting, onCancel])

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit?.(String(feedback || '').trim())
  }

  return (
    <AnimatePresence>
      {open && property && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !submitting && onCancel?.()}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          />
          <motion.form
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-t-2xl border border-ps bg-ps-surface shadow-2xl dark:border-slate-700 sm:rounded-2xl"
          >
            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Update status</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Change to <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatStatus(nextStatus)}</span>
                {property.title ? (
                  <>
                    {' '}
                    for <span className="font-medium text-slate-700 dark:text-slate-200">{property.title}</span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="space-y-3 px-5 py-4">
              <div>
                <label htmlFor="status-private-note" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Private note
                </label>
                <textarea
                  id="status-private-note"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  rows={4}
                  placeholder="Add a private note (only you can see this)…"
                  className="w-full resize-none rounded-xl border border-ps bg-ps-input px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end dark:border-slate-700">
              <button
                type="button"
                disabled={submitting}
                onClick={onCancel}
                className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-600 hover:to-teal-600 disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Submit'}
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  )
}

export default StatusFeedbackModal
