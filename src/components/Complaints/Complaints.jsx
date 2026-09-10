import { useCallback, useEffect, useMemo, useState } from 'react'
import { COMPLAINT_STATUSES, complaintsApi } from '../../api'

const STATUS_STYLES = {
  submitted: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600',
  read: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50',
  reviewing: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50',
  in_progress: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900/50',
  resolved: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-900/50',
}

const STATUS_BAR = {
  submitted: 'bg-slate-400',
  read: 'bg-emerald-500',
  reviewing: 'bg-amber-500',
  in_progress: 'bg-violet-500',
  resolved: 'bg-teal-500',
}

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-ps-input px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-transparent focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:text-white'

const statusLabel = (value) => (
  COMPLAINT_STATUSES.find((s) => s.value === value)?.label || value || 'Submitted'
)

const formatWhen = (value) => {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const Complaints = ({ user, setToast, isAdmin = false }) => {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    message: '',
  })
  const [formError, setFormError] = useState('')

  const loadComplaints = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const payload = await complaintsApi.list()
      const rows = Array.isArray(payload?.data) ? payload.data : (Array.isArray(payload) ? payload : [])
      setItems(rows)
    } catch (err) {
      setError(err.message || 'Failed to load complaints')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadComplaints()
  }, [loadComplaints])

  const openModal = () => {
    setFormError('')
    setForm({
      name: user?.fullName || user?.name || '',
      email: user?.email || '',
      phone: user?.phone_number || user?.phoneNumber || user?.phone || '',
      message: '',
    })
    setModalOpen(true)
  }

  const closeModal = () => {
    if (submitting) return
    setModalOpen(false)
    setFormError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    const name = form.name.trim()
    const email = form.email.trim()
    const phone = form.phone.trim()
    const message = form.message.trim()

    if (!name || !email || !message) {
      setFormError('Name, email, and message are required')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Enter a valid email address')
      return
    }

    setSubmitting(true)
    try {
      await complaintsApi.create({ name, email, phone, message })
      setToast?.({ type: 'success', message: 'Complaint submitted successfully' })
      setModalOpen(false)
      await loadComplaints()
    } catch (err) {
      setFormError(err.message || 'Failed to submit complaint')
      setToast?.({ type: 'error', message: err.message || 'Failed to submit complaint' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleStatusChange = async (id, status) => {
    setUpdatingId(id)
    try {
      const payload = await complaintsApi.updateStatus(id, status)
      const updated = payload?.data || payload
      setItems((prev) => prev.map((row) => (
        row.id === id
          ? { ...row, status: updated?.status || status, updatedAt: updated?.updatedAt || row.updatedAt }
          : row
      )))
      setToast?.({ type: 'success', message: 'Complaint status updated' })
    } catch (err) {
      setToast?.({ type: 'error', message: err.message || 'Failed to update status' })
    } finally {
      setUpdatingId(null)
    }
  }

  const stats = useMemo(() => {
    const total = items.length
    const open = items.filter((i) => i.status !== 'resolved').length
    const resolved = items.filter((i) => i.status === 'resolved').length
    return { total, open, resolved }
  }, [items])

  const emptyCopy = useMemo(() => (
    isAdmin
      ? 'No complaints from users yet.'
      : 'You have not submitted any complaints yet.'
  ), [isAdmin])

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:py-8 lg:pl-28 lg:pr-8 xl:pl-32 transition-colors">
      <div className="mb-5">
        <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 sm:text-2xl">
          {isAdmin ? 'User Complaints' : 'Complaints'}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
          {isAdmin
            ? 'Review user complaints and update their status.'
            : 'Track support requests and send a new complaint to the admin team.'}
        </p>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: 'Total', value: stats.total, sub: isAdmin ? 'All users' : 'Your tickets' },
          { label: 'Open', value: stats.open, sub: 'Needs attention' },
          { label: 'Resolved', value: stats.resolved, sub: 'Closed out' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-ps bg-ps-surface p-3 shadow-sm dark:border-slate-700 sm:p-4"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-xs">{card.label}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-100 sm:text-2xl">{loading ? '—' : card.value}</p>
            <p className="mt-0.5 hidden text-[11px] text-slate-500 dark:text-slate-400 sm:block">{card.sub}</p>
          </div>
        ))}
      </div>

      {!isAdmin && (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-ps bg-ps-surface p-4 shadow-sm dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-sm">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.17 48.17 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Need help from admin?</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Submit a complaint and track status updates here as they change.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-[0.98] sm:shrink-0"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add new complaint
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-ps bg-ps-surface p-4 shadow-sm dark:border-slate-700 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-slate-700">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Inbox for all portal complaints</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Change status so users see progress on their portal page.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-2xl border border-ps bg-ps-surface dark:border-slate-700" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-ps-surface px-6 py-16 text-center dark:border-slate-600 dark:bg-ps-surface">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.17 48.17 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
            </svg>
          </div>
          <p className="font-bold text-slate-700 dark:text-slate-200">{emptyCopy}</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'New submissions from users will appear in this inbox.'
              : 'When you submit one, it will show here with live status updates.'}
          </p>
          {!isAdmin && (
            <button
              type="button"
              onClick={openModal}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500"
            >
              Add your first complaint
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="overflow-hidden rounded-2xl border border-ps bg-ps-surface shadow-sm transition hover:border-emerald-300/70 dark:border-slate-700 dark:hover:border-emerald-700/60"
            >
              <div className="flex">
                <div className={`w-1.5 shrink-0 ${STATUS_BAR[item.status] || STATUS_BAR.submitted}`} />
                <div className="min-w-0 flex-1 p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLES[item.status] || STATUS_STYLES.submitted}`}>
                          {statusLabel(item.status)}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          #{item.id}
                        </span>
                        <span className="text-[11px] text-slate-400">·</span>
                        <span className="text-[11px] font-medium text-slate-400">
                          {formatWhen(item.createdAt || item.created_at)}
                        </span>
                      </div>

                      <div className="mb-3 flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/15 to-teal-500/15 text-sm font-black text-emerald-700 dark:text-emerald-300">
                          {(item.name || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </p>
                          {isAdmin && item.userAccountEmail && item.userAccountEmail !== item.email && (
                            <p className="truncate text-[11px] text-slate-400">
                              Account: {item.userAccountEmail}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mb-3 flex flex-col gap-1.5 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:flex-wrap sm:gap-x-4">
                        <span className="inline-flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          <span className="truncate">{item.email}</span>
                        </span>
                        {item.phone ? (
                          <span className="inline-flex items-center gap-1.5">
                            <svg className="h-3.5 w-3.5 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                            {item.phone}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                            No phone
                          </span>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 dark:border-slate-700/80 dark:bg-slate-900/40">
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Message</p>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {item.message}
                        </p>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="w-full shrink-0 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40 sm:w-52">
                        <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Update status
                        </label>
                        <select
                          value={item.status || 'submitted'}
                          disabled={updatingId === item.id}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-ps-surface px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {COMPLAINT_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="complaint-modal-title"
          onClick={closeModal}
        >
          <div
            className="max-h-[92vh] w-full max-w-lg overflow-hidden rounded-t-2xl border border-ps bg-ps-surface shadow-2xl dark:border-slate-700 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative overflow-hidden border-b border-ps bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-600 px-5 py-5 text-white dark:border-slate-700 sm:px-6">
              <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-10 left-10 h-24 w-24 rounded-full bg-white/10" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">PropSync support</p>
                  <h2 id="complaint-modal-title" className="mt-1 text-lg font-black">
                    Add new complaint
                  </h2>
                  <p className="mt-1 text-xs text-white/80">
                    Name, email, and message are required. Phone is optional.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg p-2 text-white/80 transition hover:bg-white/15 hover:text-white"
                  aria-label="Close"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-4 overflow-y-auto p-5 sm:p-6">
              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3.5 text-xs font-semibold text-rose-600 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400">
                  <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className={FIELD}
                  placeholder="Your name"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className={FIELD}
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Phone number <span className="normal-case tracking-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className={FIELD}
                  placeholder="e.g. 03XX XXXXXXX"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Message <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={form.message}
                  onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                  rows={5}
                  className={`${FIELD} resize-y`}
                  placeholder="Describe your issue..."
                  required
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-60"
                >
                  {submitting ? 'Submitting…' : 'Submit complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Complaints
