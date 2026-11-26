import { useEffect, useState } from 'react'
import { adminApi } from '../../../api'
import ApiHitsRangeBar from '../../../components/ApiHitsRangeBar/ApiHitsRangeBar'
import { monthStartYmd, pktYmd, usageOptsFromRange } from '../../../utils/apiHitsRange'

const CARD = 'bg-ps-surface rounded-2xl border border-ps shadow-sm dark:border-slate-700'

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

const n = (value) => Number(value || 0).toLocaleString('en-US')

const Stat = ({ label, value, sub }) => (
  <div className={`${CARD} p-4`}>
    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
    <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-100">{value}</p>
    {sub ? <p className="mt-1 text-xs text-slate-500">{sub}</p> : null}
  </div>
)

const MSG_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'thisweek', label: 'This week' },
  { id: 'lastweek', label: 'Last week' },
  { id: 'custom', label: 'Custom range' },
]

const AdminUserDetail = ({ userId, onBack }) => {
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
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
          </svg>
          All users
        </button>
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">{name}</h1>
          <p className="text-xs text-slate-500">{user.email}</p>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      ) : null}

      {loading && !detail ? (
        <p className="text-sm text-slate-500">Loading user details…</p>
      ) : (
        <>
          <div className={`${CARD} p-5`}>
            <h2 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-slate-100">Account</h2>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ['User ID', user.id],
                ['Role', user.role],
                ['Name', user.name || '—'],
                ['Email', user.email],
                ['Phone', user.phone_number || '—'],
                ['Joined', formatWhen(user.created_at)],
                ['First login pending', user.is_first_login ? 'Yes' : 'No'],
                ['WhatsApp JID', user.bound_whatsapp_jid || 'Not bound'],
                ['WhatsApp phone', user.bound_whatsapp_phone || '—'],
                ['Last message', formatWhen(counts.last_message_at)],
                ['Last API hit', formatWhen(counts.last_api_hit_at)],
                ['Billing', billing.status || '—'],
                ['Days left', billing.daysLeft == null ? '—' : (billing.daysLeft <= 0 ? 'Locked / paywall' : `${billing.daysLeft} day(s)`)],
                ['Paid until', formatWhen(billing.currentPeriodEnd)],
                ['Grace until', formatWhen(billing.graceUntil)],
                ['Last paid', formatWhen(billing.lastPaidAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
                  <dd className="mt-0.5 break-all text-sm font-semibold text-slate-800 dark:text-slate-200">{value ?? '—'}</dd>
                </div>
              ))}
            </dl>
            {String(user.role || '').toLowerCase() !== 'admin' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {['complimentary', 'mark_paid', 'unpaid', 'cancel', 'refund'].map((action) => (
                  <button
                    key={action}
                    type="button"
                    disabled={Boolean(billingBusy)}
                    onClick={() => runBilling(action)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {billingBusy === action ? 'Saving…' : action.replace('_', ' ')}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Stat label="Messages" value={n(counts.message_count)} sub="Scraped WhatsApp rows" />
            <Stat label="Normalized" value={n(counts.normalized_count)} sub="Messages with extract rows" />
            <Stat label="Pending" value={n(counts.pending_count)} sub="Not normalized yet" />
            <Stat label="Listings" value={n(counts.listing_count)} sub="Property cards" />
            <Stat label="API hits" value={n(counts.api_hits)} sub="All-time OpenAI calls" />
            <Stat label="Chats" value={n(counts.chat_count)} sub={`${n(counts.monitored_chats)} monitored`} />
          </div>

          <div className={`${CARD} p-5`}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">Scraped messages</h2>
                <p className="text-xs text-slate-500">Unique texts saved, and every message the scraper saw in the selected PKT range</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                {MSG_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMsgPreset(item.id)}
                    className={`h-9 rounded-xl px-3 text-xs font-bold ${
                      msgPreset === item.id
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                {msgPreset === 'custom' ? (
                  <>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">From</span>
                      <input
                        type="date"
                        value={msgFrom}
                        max={msgTo}
                        onChange={(e) => setMsgFrom(e.target.value)}
                        className="h-9 rounded-xl border border-slate-200 bg-ps-surface px-3 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">To</span>
                      <input
                        type="date"
                        value={msgTo}
                        min={msgFrom}
                        max={pktYmd()}
                        onChange={(e) => setMsgTo(e.target.value)}
                        className="h-9 rounded-xl border border-slate-200 bg-ps-surface px-3 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                      />
                    </label>
                  </>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-8">
              <div>
                <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{n(messages.unique ?? messages.total)}</p>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Unique</p>
              </div>
              <div>
                <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{n(messages.actual ?? messages.total)}</p>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Actual scraped</p>
              </div>
              <p className="pb-1 text-sm font-bold text-slate-400">{messages.rangeLabel || 'Selected range'}</p>
            </div>
            <p className="mt-1 text-xs text-slate-500">{n(chats.length)} monitored chat{chats.length === 1 ? '' : 's'}</p>
            {chats.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 font-bold">Chatroom</th>
                      <th className="py-2 font-bold text-right">Unique</th>
                      <th className="py-2 font-bold text-right">Actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chats.map((chat) => (
                      <tr key={chat.jid} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-2">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">{chat.name || chat.jid}</p>
                          <p className="text-[10px] text-slate-400">{chat.jid}</p>
                        </td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-slate-100">{n(chat.message_count)}</td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-slate-100">{n(chat.actual_count ?? chat.message_count)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">No monitored chatrooms for this user.</p>
            )}
          </div>

          <div className={`${CARD} p-5`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">OpenAI API hits</h2>
                <p className="text-xs text-slate-500">Normalization calls for this user (PKT)</p>
              </div>
              <ApiHitsRangeBar
                preset={preset}
                onPreset={setPreset}
                from={from}
                to={to}
                onFrom={setFrom}
                onTo={setTo}
              />
            </div>
            <p className="text-3xl font-black text-emerald-600">
              {n(usage.hits)}
              <span className="ml-2 text-sm font-bold text-slate-400">{usage.rangeLabel || usage.monthLabel || 'Selected range'}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Successful: {n(usage.okHits)} · Current month: {n(usage.currentMonth)} · All time: {n(usage.allTime)}
            </p>
            {(usage.custom || usage.grain === 'day') && Array.isArray(usage.byPeriod) && usage.byPeriod.length > 0 ? (
              <div className="mt-4 overflow-x-auto">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">In this range</p>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 font-bold">{usage.grain === 'day' ? 'Day' : 'Month'}</th>
                      <th className="py-2 font-bold text-right">Hits</th>
                      <th className="py-2 font-bold text-right">OK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.byPeriod.map((row) => (
                      <tr key={row.key || row.label} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-2 font-semibold text-slate-700 dark:text-slate-300">{row.label}</td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-slate-100">{n(row.hits)}</td>
                        <td className="py-2 text-right text-slate-500">{n(row.ok)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {Array.isArray(usage.byMonth) && usage.byMonth.length > 0 ? (
              <div className="mt-4 overflow-x-auto">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent months</p>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 font-bold">Month</th>
                      <th className="py-2 font-bold text-right">Hits</th>
                      <th className="py-2 font-bold text-right">OK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.byMonth.map((row) => (
                      <tr key={row.key || `${row.year}-${row.month}`} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-2 font-semibold text-slate-700 dark:text-slate-300">{row.label}</td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-slate-100">{n(row.hits)}</td>
                        <td className="py-2 text-right text-slate-500">{n(row.ok)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">No API hits recorded for this user yet.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default AdminUserDetail
