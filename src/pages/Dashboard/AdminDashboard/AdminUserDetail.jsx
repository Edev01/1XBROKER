import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, UserRound } from 'lucide-react'
import { adminApi } from '../../../api'
import ApiHitsRangeBar from '../../../components/ApiHitsRangeBar/ApiHitsRangeBar'
import { Badge, Button, ConfirmDialog, Input, Notice, Page, PageHeader, Section, SkeletonBlock, StatStrip, Table, Tabs } from '../../../components/ui'
import { contactLabel, displayName } from '../../../lib/contact'
import { monthStartYmd, pktYmd, usageOptsFromRange } from '../../../utils/apiHitsRange'
import { BILLING_ACTIONS } from './billingActions'
import UsageTable from './UsageTable'
import { billingStatus, daysLeftText, formatCount, formatDate } from './userFormat'

const Facts = ({ items }) => (
  <dl className="divide-y divide-line text-sm">
    {items.map(([label, value]) => (
      <div key={label} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
        <dt className="shrink-0 text-muted">{label}</dt>
        <dd className="min-w-0 break-words text-right font-medium">{value || 'Not recorded'}</dd>
      </div>
    ))}
  </dl>
)

const Figure = ({ label, value }) => (
  <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="text-2xl font-semibold tabular-nums">{formatCount(value)}</dd>
  </div>
)

const MSG_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'thisweek', label: 'This week' },
  { id: 'lastweek', label: 'Last week' },
  { id: 'custom', label: 'Custom dates' },
]

const AdminUserDetail = ({ userId, setToast, onBillingChanged }) => {
  const [preset, setPreset] = useState('month')
  const [from, setFrom] = useState(monthStartYmd())
  const [to, setTo] = useState(pktYmd())
  const [msgPreset, setMsgPreset] = useState('today')
  const [msgFrom, setMsgFrom] = useState(pktYmd())
  const [msgTo, setMsgTo] = useState(pktYmd())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [billingBusy, setBillingBusy] = useState('')
  const [pendingAction, setPendingAction] = useState('')

  const usageOpts = () => usageOptsFromRange({ preset, from, to })

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const payload = await adminApi.getUser(userId, {
          ...usageOpts(),
          msgPreset,
          msgFrom,
          msgTo,
        })
        if (cancelled) return
        setDetail(payload?.data || payload)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load user')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [userId, preset, from, to, msgPreset, msgFrom, msgTo])

  const user = detail?.user || {}
  const counts = detail?.counts || {}
  const usage = detail?.usage || {}
  const billing = detail?.billing || {}
  const messages = detail?.messages || {}
  const chats = Array.isArray(messages.chats) ? messages.chats : []
  const name = user.name || user.email?.split('@')[0] || 'User'

  const runBilling = async (action) => {
    setBillingBusy(action)
    setError('')
    try {
      await adminApi.setBilling(userId, action)
      setToast?.({ type: 'success', message: `${BILLING_ACTIONS[action].done}: ${name}` })
      onBillingChanged?.()
      const payload = await adminApi.getUser(userId, {
        ...usageOpts(),
        msgPreset,
        msgFrom,
        msgTo,
      })
      setDetail(payload?.data || payload)
    } catch (err) {
      setError(err.message || 'Billing update failed')
    } finally {
      setBillingBusy('')
      setPendingAction('')
    }
  }

  const isAdmin = String(user.role || '').toLowerCase() === 'admin'
  const badge = billingStatus(isAdmin ? 'complimentary' : billing.status)
  const phone = String(user.bound_whatsapp_phone || '').replace(/^\+/, '')

  return (
    <Page
      className="space-y-6"
      header={(
        <PageHeader
          overlap
          icon={UserRound}
          title={detail ? name : 'User details'}
          description={user.email}
          badge={detail ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
          back={(
            <Link to="/admin/users" className="mb-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-link hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" /> All users
            </Link>
          )}
        />
      )}
    >
      {error ? <Notice tone="danger" title={detail ? 'That did not work' : 'This user could not be loaded'}>{error}</Notice> : null}

      {!detail ? (loading ? (
        <div role="status" aria-label="Loading user details" className="space-y-6">
          <SkeletonBlock className="h-24 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      ) : null) : (
        <>
          <StatStrip
            items={[
              { label: 'Messages saved', value: counts.message_count },
              { label: 'Read', value: counts.normalized_count, note: `${formatCount(counts.pending_count)} waiting` },
              { label: 'Listings found', value: counts.listing_count },
              { label: 'Chats', value: counts.chat_count, note: `${formatCount(counts.monitored_chats)} monitored` },
              { label: 'AI requests', value: counts.api_hits, note: 'All time' },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-3">
            <Section title="Account">
              <Facts items={[
                ['Name', user.name],
                ['Phone', user.phone_number],
                ['Role', isAdmin ? 'Admin' : 'Agent'],
                ['User ID', user.id],
                ['Joined', formatDate(user.created_at)],
                ['Own password set', user.is_first_login ? 'Not yet' : 'Yes'],
              ]} />
            </Section>
            <Section title="WhatsApp">
              <Facts items={[
                ['Status', user.bound_whatsapp_jid || phone ? 'Linked' : 'Not linked'],
                ['Linked number', phone ? `+${phone}` : contactLabel(user.bound_whatsapp_jid) || 'None'],
                ['Last message', formatDate(counts.last_message_at, true)],
                ['Last AI request', formatDate(counts.last_api_hit_at, true)],
              ]} />
            </Section>
            <Section title="Billing">
              <Facts items={[
                ['Status', badge.label],
                ['Time left', isAdmin || billing.daysLeft == null ? 'No limit' : billing.daysLeft <= 0 ? 'Locked' : daysLeftText(billing.daysLeft)],
                ['Paid until', formatDate(billing.currentPeriodEnd)],
                ['Grace period ends', formatDate(billing.graceUntil)],
                ['Last paid', formatDate(billing.lastPaidAt)],
              ]} />
            </Section>
          </div>

          {isAdmin ? null : (
            <Section title="Change billing" description="You will be asked to confirm before anything changes.">
              <div className="flex flex-wrap gap-2">
                {Object.entries(BILLING_ACTIONS).map(([action, { label, danger }]) => (
                  <Button
                    key={action}
                    variant="secondary"
                    disabled={Boolean(billingBusy)}
                    onClick={() => setPendingAction(action)}
                    className={danger ? '!text-danger dark:!text-rose-300' : undefined}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </Section>
          )}

          <Section title="Saved messages" description="From monitored chats. Repeated messages count once under Unique. Dates are in Pakistan time.">
            <div className="max-w-full overflow-x-auto"><Tabs label="Message dates" tabs={MSG_PRESETS} value={msgPreset} onChange={setMsgPreset} /></div>
            {msgPreset === 'custom' ? (
              <div className="mt-4 flex flex-wrap gap-4">
                <Input label="From" type="date" value={msgFrom} max={msgTo} onChange={(e) => setMsgFrom(e.target.value)} />
                <Input label="To" type="date" value={msgTo} min={msgFrom} max={pktYmd()} onChange={(e) => setMsgTo(e.target.value)} />
              </div>
            ) : null}
            <div aria-busy={loading} className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <dl className="my-5 flex flex-wrap gap-10">
                <Figure label="Unique" value={messages.unique ?? messages.total} />
                <Figure label="All received" value={messages.actual ?? messages.total} />
              </dl>
              {messages.rangeLabel ? <p className="mb-3 text-sm text-muted">{messages.rangeLabel}</p> : null}
              <Table
                bare
                caption="Saved messages by chat"
                rows={chats}
                rowKey={(chat) => chat.jid}
                empty="This user has no monitored chats."
                columns={[
                  { key: 'name', header: 'Chat', render: (chat) => <span className="font-medium">{displayName(chat.name, chat.jid)}</span> },
                  { key: 'unique', header: 'Unique', align: 'right', render: (chat) => formatCount(chat.message_count) },
                  { key: 'all', header: 'All received', align: 'right', render: (chat) => formatCount(chat.actual_count ?? chat.message_count) },
                ]}
              />
            </div>
          </Section>

          <Section title="AI requests" description="Requests made to read this user's messages. Dates are in Pakistan time.">
            <ApiHitsRangeBar {...{ preset, from, to }} onPreset={setPreset} onFrom={setFrom} onTo={setTo} />
            <div aria-busy={loading} className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <dl className="my-5 flex flex-wrap gap-10">
                <Figure label={usage.rangeLabel || usage.monthLabel || 'Selected dates'} value={usage.hits} />
                <Figure label="Successful" value={usage.okHits} />
                <Figure label="This month" value={usage.currentMonth} />
                <Figure label="All time" value={usage.allTime} />
              </dl>
              {(usage.custom || usage.grain === 'day') && usage.byPeriod?.length ? (
                <div className="mb-6">
                  <h3 className="mb-2 text-sm font-semibold">Selected dates</h3>
                  <UsageTable bare caption="AI requests in the selected dates" rows={usage.byPeriod} period={usage.grain === 'day' ? 'Day' : 'Month'} />
                </div>
              ) : null}
              <h3 className="mb-2 text-sm font-semibold">Recent months</h3>
              <UsageTable bare caption="AI requests by month" rows={usage.byMonth} empty="No requests recorded for this user yet." />
            </div>
          </Section>
        </>
      )}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={BILLING_ACTIONS[pendingAction]?.title(name)}
        description={BILLING_ACTIONS[pendingAction]?.description}
        confirmLabel={BILLING_ACTIONS[pendingAction]?.label}
        danger={BILLING_ACTIONS[pendingAction]?.danger}
        loading={Boolean(billingBusy)}
        onConfirm={() => runBilling(pendingAction)}
        onCancel={() => setPendingAction('')}
      />
    </Page>
  )
}

export default AdminUserDetail
