import { useCallback, useEffect, useState } from 'react'
import { Inbox, LifeBuoy, Mail, Phone, Plus } from 'lucide-react'
import { COMPLAINT_STATUSES, complaintsApi } from '../../api'
import { Badge, Button, Card, EmptyState, Input, Modal, Notice, Page, PageBar, PageHeader, Select, SkeletonBlock, Tabs, Textarea } from '../ui'

const TONES = { submitted: 'neutral', read: 'info', reviewing: 'warning', in_progress: 'warning', resolved: 'success' }

const statusLabel = (value) => COMPLAINT_STATUSES.find((s) => s.value === value)?.label || value || 'Submitted'

const formatWhen = (value) => {
  const date = new Date(value || NaN)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const isOpen = (item) => item.status !== 'resolved'

const Complaint = ({ item, isAdmin, updating, onStatusChange }) => (
  <Card as="li" className="flex flex-col gap-5 p-5 sm:flex-row">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <Badge tone={TONES[item.status]}>{statusLabel(item.status)}</Badge>
        <span>{formatWhen(item.createdAt || item.created_at)}</span>
        <span>Ticket {item.id}</span>
      </div>
      <p className="mt-3 max-w-prose whitespace-pre-wrap break-words text-base leading-7 text-ink">{item.message}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted">
        <span className="font-medium text-ink">{item.name}</span>
        <a href={`mailto:${item.email}`} className="inline-flex min-w-0 items-center gap-1.5 rounded-sm hover:text-ink hover:underline">
          <Mail className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{item.email}</span>
        </a>
        {item.phone ? (
          <a href={`tel:${item.phone}`} className="inline-flex items-center gap-1.5 rounded-sm hover:text-ink hover:underline">
            <Phone className="size-4 shrink-0" aria-hidden="true" />{item.phone}
          </a>
        ) : null}
        {isAdmin && item.userAccountEmail && item.userAccountEmail !== item.email ? <span>Account: {item.userAccountEmail}</span> : null}
      </div>
    </div>
    {isAdmin ? (
      <div className="w-full shrink-0 sm:w-48">
        <Select
          label="Status"
          options={COMPLAINT_STATUSES}
          value={item.status || 'submitted'}
          disabled={updating}
          onChange={(event) => onStatusChange(item.id, event.target.value)}
        />
      </div>
    ) : null}
  </Card>
)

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
  const [errors, setErrors] = useState({})
  const [view, setView] = useState('all')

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
    setErrors({})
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

    const found = {}
    if (!name) found.name = 'Enter your name'
    if (!email) found.email = 'Enter your email address'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) found.email = 'Enter an email address like name@example.com'
    if (!message) found.message = 'Describe the problem'
    setErrors(found)
    const firstInvalid = ['message', 'name', 'email'].find((key) => found[key])
    if (firstInvalid) {
      e.currentTarget.elements[firstInvalid]?.focus()
      return
    }

    setSubmitting(true)
    try {
      await complaintsApi.create({ name, email, phone, message })
      setToast?.({ type: 'success', message: 'Complaint sent' })
      setModalOpen(false)
      await loadComplaints()
    } catch (err) {
      setFormError(err.message || 'Your complaint was not sent. Try again.')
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

  const openCount = items.filter(isOpen).length
  const tabs = [
    { id: 'all', label: `All ${items.length}` },
    { id: 'open', label: `Open ${openCount}` },
    { id: 'resolved', label: `Resolved ${items.length - openCount}` },
  ]
  const shown = items.filter((item) => view === 'all' || isOpen(item) === (view === 'open'))
  const field = (name) => ({
    name,
    value: form[name],
    error: errors[name],
    onChange: (event) => {
      const { value } = event.target
      setForm((prev) => ({ ...prev, [name]: value }))
      setErrors((prev) => ({ ...prev, [name]: '' }))
    },
  })
  const newButton = <Button icon={Plus} onClick={openModal}>New complaint</Button>

  return (
    <Page
      header={(
        <PageHeader
          overlap
          icon={LifeBuoy}
          title={isAdmin ? 'Complaints' : 'Support'}
          description={isAdmin
            ? 'Update the status so people can see what is happening with their complaint.'
            : 'Tell the admin team about a problem and follow its progress here.'}
        />
      )}
    >
      {items.length && !error ? (
        <PageBar className="mb-8">
          <Tabs round label="Filter complaints" tabs={tabs} value={view} onChange={setView} />
          {isAdmin ? null : <Button icon={Plus} className="!h-11 !rounded-full max-sm:w-full" onClick={openModal}>New complaint</Button>}
        </PageBar>
      ) : null}

      {error ? (
        <Notice tone="danger" className="shadow-xl" title="Complaints could not be loaded" action={<Button size="sm" variant="secondary" onClick={loadComplaints}>Try again</Button>}>{error}</Notice>
      ) : loading && !items.length ? (
        <div role="status" aria-label="Loading complaints" className="mx-auto max-w-4xl space-y-4">
          {[1, 2, 3].map((n) => <SkeletonBlock key={n} className="h-36 rounded-2xl" />)}
        </div>
      ) : !items.length ? (
        <Card className="mx-auto max-w-4xl shadow-xl">
          <EmptyState
            icon={Inbox}
            title={isAdmin ? 'No complaints' : 'You have no complaints'}
            description={isAdmin ? 'New complaints from agents will appear here.' : 'If something is not working, send the details and the admin team will look into it.'}
            action={isAdmin ? null : newButton}
          />
        </Card>
      ) : (
        <>
          {shown.length ? (
            <ul className="mx-auto max-w-4xl space-y-4">
              {shown.map((item) => (
                <Complaint key={item.id} item={item} isAdmin={isAdmin} updating={updatingId === item.id} onStatusChange={handleStatusChange} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={Inbox} title={view === 'open' ? 'Nothing is open' : 'Nothing is resolved yet'} action={<Button variant="secondary" onClick={() => setView('all')}>Show all</Button>} />
          )}
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title="New complaint"
        description="Say what you were doing and what went wrong."
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={submitting}>Cancel</Button>
            <Button type="submit" form="complaint-form" loading={submitting}>{submitting ? 'Sending…' : 'Send complaint'}</Button>
          </>
        }
      >
        <form id="complaint-form" onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          {formError ? <Notice tone="danger" title="Complaint not sent">{formError}</Notice> : null}
          <Textarea label="Message" {...field('message')} data-autofocus />
          <Input label="Name" autoComplete="name" {...field('name')} />
          <Input label="Email" type="email" autoComplete="email" {...field('email')} />
          <Input label="Phone number" type="tel" autoComplete="tel" optional {...field('phone')} />
        </form>
      </Modal>
    </Page>
  )
}

export default Complaints
