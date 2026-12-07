import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BadgeCheck, Building2, ChartNoAxesColumn, ChevronRight, Inbox, LifeBuoy, MessagesSquare, Search, Sparkles, UserPlus, Users, WalletCards } from 'lucide-react'
import { COMPLAINT_STATUSES } from '../../../api'
import { AnimatedNumber, Badge, EmptyState, Notice, SkeletonBlock } from '../../../components/ui'
import CityNight from '../../../features/dashboard/CityNight'
import { Hero, HERO_BAR, HERO_BUTTON, HERO_FIELD } from '../../../features/dashboard/Hero'
import { Panel, PanelLink, QuickActions, StatusDot } from '../../../features/dashboard/Panel'
import PeriodSwitch from '../../../features/dashboard/PeriodSwitch'
import { StatCard } from '../../../features/dashboard/StatCard'
import { periodCount } from '../../../features/dashboard/feedStats'
import { usePeriod } from '../../../features/dashboard/usePeriod'
import { postedLabel } from '../../../utils/propertyFormat'
import { getAdminDaysLeft } from '../../../utils/subscription'
import NewUsersChart from './NewUsersChart'
import { monthlyRows, usePeriodUsage } from './usageSeries'
import { billingBadge, daysLeftText, formatCount, formatDate } from './userFormat'

const charts = import('./AdminCharts')
const RequestsArea = lazy(() => charts.then((m) => ({ default: m.RequestsArea })))
const RequestsGraph = lazy(() => charts.then((m) => ({ default: m.RequestsGraph })))
const AgentPanels = lazy(() => charts.then((m) => ({ default: m.AgentPanels })))

const timeOf = (value) => new Date(value || NaN).getTime()
const userUrl = (user) => `/admin/users/${encodeURIComponent(user.id)}`

/** Counts dates in the period. Null when some are missing, because the count would be wrong. */
const countDates = (values, days) => {
  const rows = values.map((value) => ({ time: timeOf(value) }))
  return rows.some((r) => Number.isNaN(r.time)) ? null : periodCount(rows, -Infinity, days)
}

/** Agents per billing status. The slot keeps each status in its own colour. */
const plansOf = (agents) => {
  const plans = ['Paid', 'Free access', 'Unpaid', 'Past due', 'Cancelled or other'].map((name, slot) => ({ name, slot, count: 0 }))
  agents.forEach((agent) => {
    const { label } = billingBadge(agent)
    const plan = plans.find(({ name }) => name === label) || plans[4]
    plan.count += 1
  })
  return plans.filter((plan) => plan.count)
}

/** People who are locked out, or will be within five days. */
const needsPayment = (users) => users
  .map((user) => ({ user, left: getAdminDaysLeft(user) }))
  .filter(({ left }) => left != null && left <= 5)
  .sort((a, b) => a.left - b.left)

const UserSearch = () => {
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  return (
    <form
      role="search"
      className={HERO_BAR}
      onSubmit={(event) => {
        event.preventDefault()
        navigate('/admin/users', { state: { term: term.trim() } })
      }}
    >
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">Find a user</span>
        <Search className="pointer-events-none absolute left-4 top-3.5 size-5 text-muted" aria-hidden="true" />
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Name or email" className={`${HERO_FIELD} placeholder:text-muted`} />
      </label>
      <button type="submit" className={HERO_BUTTON}>Find user</button>
    </form>
  )
}

const UserRow = ({ user, detail }) => {
  const badge = billingBadge(user)
  return (
    <li>
      <Link to={userUrl(user)} className="flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-sunken">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-500/30 dark:text-brand-100" aria-hidden="true">
          {user.fullName.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{user.fullName}</span>
          <span className="block truncate text-xs text-muted">{detail}</span>
        </span>
        <Badge tone={badge.tone} className="shrink-0">{badge.label}</Badge>
        <ChevronRight className="size-4 shrink-0 text-muted max-sm:hidden" aria-hidden="true" />
      </Link>
    </li>
  )
}

const aiHealth = (usage) => {
  const month = usage?.byMonth?.find((row) => row.label === usage.currentMonthLabel)
  if (!month || month.ok == null) return null
  const hits = Number(month.hits) || 0
  const detail = `${formatCount(month.ok)} of ${formatCount(hits)} requests succeeded this month`
  if (!hits) return { tone: 'success', title: 'AI reading is idle', detail: 'No requests yet this month' }
  const rate = Number(month.ok) / hits
  if (rate >= 0.95) return { tone: 'success', title: 'AI reading is working normally', detail }
  return rate >= 0.8
    ? { tone: 'warning', title: 'Some AI requests are failing', detail }
    : { tone: 'danger', title: 'Many AI requests are failing', detail }
}

const SystemHealth = ({ usage, checkedAt, refreshError, order }) => {
  const checked = checkedAt ? postedLabel(new Date(checkedAt).toISOString()).toLowerCase() : ''
  const items = [
    refreshError
      ? { tone: 'danger', title: 'The server is not answering', detail: `Last answer ${checked}` }
      : { tone: 'success', title: 'The server is responding', detail: `Checked ${checked}` },
    aiHealth(usage),
  ].filter(Boolean)
  return (
    <Panel title="System health" order={order}>
      <ul className="space-y-4">
        {items.map(({ tone, title, detail }) => (
          <li key={title} className="flex items-start gap-3 text-sm">
            <span className="mt-1.5"><StatusDot tone={tone} /></span>
            <span><span className="block font-medium text-ink">{title}</span><span className="text-muted">{detail}</span></span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

const OpenComplaints = ({ complaints, open, order }) => (
  <Panel title="Open complaints" order={order} actions={<PanelLink to="/admin/complaints">View all</PanelLink>}>
    {complaints === undefined ? <SkeletonBlock className="h-24" /> : complaints === null ? (
      <p className="text-sm text-muted">Complaints could not be loaded.</p>
    ) : open.length ? (
      <ul className="-my-3 divide-y divide-line">
        {open.slice(0, 4).map((item) => (
          <li key={item.id} className="py-3 text-sm">
            <p className="line-clamp-2 text-ink">{item.message}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
              {item.name}<Badge tone="warning">{COMPLAINT_STATUSES.find((status) => status.value === item.status)?.label || 'Submitted'}</Badge>
            </p>
          </li>
        ))}
      </ul>
    ) : <p className="text-sm text-muted">Every complaint has been resolved.</p>}
  </Panel>
)

const GraphSkeleton = ({ className = 'h-96' }) => (
  <div role="status" aria-label="Loading graphs" className="h-full"><SkeletonBlock className={`!rounded-2xl ${className}`} /></div>
)

/** Admin home. Every figure comes from the accounts, AI usage and complaints the server already provides. */
const AdminOverview = ({ user, users, usage, complaints, loading, checkedAt, refreshError }) => {
  const [period, setPeriod] = usePeriod()
  const { days } = period
  const requests = usePeriodUsage(days)

  const agents = users.filter((u) => u.role !== 'admin')
  const statusCount = (...names) => agents.filter((u) => names.includes(String(u.billingStatus).toLowerCase())).length
  const total = (key) => users.reduce((sum, u) => sum + u[key], 0)
  const due = needsPayment(agents)
  const joined = countDates(agents.map((u) => u.joinedAt), days)
  const paid = countDates(agents.map((u) => u.lastPaidAt).filter(Boolean), days)
  const sent = complaints ? countDates(complaints.map((item) => item.createdAt || item.created_at), days) : complaints
  const open = complaints ? complaints.filter((item) => item.status !== 'resolved') : []
  const recent = [...users].filter((u) => !Number.isNaN(timeOf(u.joinedAt))).sort((a, b) => timeOf(b.joinedAt) - timeOf(a.joinedAt)).slice(0, 6)

  const saved = total('messageCount')
  const read = total('normalizedCount')
  const found = total('listingCount')
  const topAgents = agents.filter((u) => u.messageCount).sort((a, b) => b.messageCount - a.messageCount).slice(0, 6).map((u) => ({ name: u.fullName, count: u.messageCount }))
  const pipeline = saved ? [{ name: 'Messages saved', count: saved }, { name: 'Read by AI', count: read }, { name: 'Listings found', count: found }] : []

  const hits = requests?.hits
  const beforeText = { day: 'yesterday, the whole day', week: 'in the 7 days before', month: 'in the 30 days before' }[period.id]
  const followUp = due.length ? `${due.length} agent${due.length === 1 ? ' is' : 's are'} locked or due to pay within 5 days.` : 'No payments need following up in the next 5 days.'
  const drawn = (graph, ready = true, className) => (ready ? <Suspense fallback={<GraphSkeleton className={className} />}>{graph}</Suspense> : <GraphSkeleton className={className} />)

  return (
    <div>
      <Hero user={user} tall art={<CityNight count={hits || 0} period={period.id} unit={['an AI request', 'AI requests']} />} bar={<UserSearch />}>
        <div className="mt-5 min-h-32" aria-live="polite">
          {hits == null ? null : (
            <p className="flex flex-wrap items-end gap-x-4 gap-y-1">
              <span className="hero-number text-7xl font-semibold tracking-tighter sm:text-8xl"><AnimatedNumber value={hits} slow /></span>{' '}
              <span className="max-w-40 pb-1.5 text-lg leading-6">AI request{hits === 1 ? '' : 's'} {period.text}</span>
            </p>
          )}
          {loading ? null : <p className="mt-3 text-sm text-brand-200">{followUp}</p>}
        </div>
      </Hero>

      <div className="content-enter mx-auto w-full max-w-[1600px] space-y-4 px-4 pb-6 pt-8 sm:space-y-6 sm:px-6 lg:px-8 lg:pb-8">
        <div className="pointer-events-none sticky top-3 z-20 flex justify-center"><PeriodSwitch period={period} onChange={setPeriod} /></div>
        <p className="text-center text-sm text-muted">
          The first four cards and the AI requests graph follow this choice.{checkedAt ? ` Updated ${postedLabel(new Date(checkedAt).toISOString()).toLowerCase()}.` : ''}
        </p>
        {refreshError ? <Notice tone="warning" title="Showing the last figures received">{refreshError}</Notice> : null}

        <section aria-label="Overview" className="grid gap-4 sm:gap-6 lg:grid-cols-12">
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:order-2 lg:col-span-5">
            <StatCard
              order={1} to="/admin/usage" icon={Sparkles} label="AI requests" loading={requests === undefined} unavailable={hits == null} value={hits}
              note={requests?.before != null ? `${formatCount(requests.before)} ${beforeText}` : period.text} spark={requests?.rows?.map((r) => r.hits)}
            />
            <StatCard
              order={2} to="/admin/users" icon={UserPlus} label="New agents" loading={loading} unavailable={!joined} value={joined?.count}
              trend={joined ? { delta: joined.delta, against: period.before } : null} spark={joined?.series}
            />
            <StatCard
              order={3} to="/admin/users" icon={WalletCards} label="Agents who paid" loading={loading} unavailable={!paid} value={paid?.count}
              note="By date of last payment" spark={paid?.series}
            />
            <StatCard
              order={4} to="/admin/complaints" icon={LifeBuoy} label="New complaints" loading={complaints === undefined} unavailable={!sent} value={sent?.count}
              note={`${formatCount(open.length)} still open in total`} spark={sent?.series}
            />
          </div>
          <div className="min-w-0 lg:col-span-7">
            {drawn(<RequestsArea rows={requests?.rows} description={`Requests made to read WhatsApp messages ${days === 1 ? 'in the last 7 days' : period.text}`} />, requests !== undefined, 'h-full min-h-96')}
          </div>
        </section>

        <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard compact order={1} to="/admin/users" icon={Users} label="Total agents" loading={loading} value={agents.length} note="Not counting admins" />
          <StatCard compact order={2} to="/admin/users" icon={BadgeCheck} label="Active subscriptions" loading={loading} value={statusCount('active')} note={`${statusCount('complimentary')} more on free access`} />
          <StatCard compact order={3} to="/admin/users" icon={MessagesSquare} label="Messages saved" loading={loading} value={saved} note={saved ? `${Math.round((read / saved) * 100)}% read by AI` : 'None yet'} />
          <StatCard compact order={4} to="/admin/users" icon={Building2} label="Listings found" loading={loading} value={found} note={`From ${formatCount(total('monitoredChats'))} monitored chats`} />
        </section>

        <div className="reveal">{drawn(<AgentPanels plans={plansOf(agents)} topAgents={topAgents} pipeline={pipeline} />, !loading)}</div>

        <div className="reveal grid gap-4 sm:gap-6 lg:grid-cols-2">
          <div className="min-w-0">{drawn(<RequestsGraph rows={monthlyRows(usage)} description="All agents, per month" />, usage !== undefined)}</div>
          <div className="min-w-0">{loading ? <GraphSkeleton /> : <NewUsersChart users={users} />}</div>
        </div>

        {loading ? null : (
          <>
            <div className="reveal grid gap-4 sm:gap-6 lg:grid-cols-12">
              <Panel title="Recent users" className="lg:col-span-7" order={5} actions={<PanelLink to="/admin/users">View all</PanelLink>}>
                {recent.length ? (
                  <ul className="-mx-2 -my-1">{recent.map((u) => <UserRow key={u.id} user={u} detail={`Joined ${formatDate(u.joinedAt)}`} />)}</ul>
                ) : <EmptyState icon={Users} title="No users yet" description="Create the first account to get started." action={<PanelLink to="/admin/users/new">Create user</PanelLink>} />}
              </Panel>
              <Panel title="Payments to follow up" className="lg:col-span-5" order={6} description={due.length ? 'Locked, or due within 5 days' : undefined}>
                {due.length ? (
                  <ul className="-mx-2 -my-1">
                    {due.slice(0, 5).map(({ user: u, left }) => <UserRow key={u.id} user={u} detail={left > 0 ? `${daysLeftText(left)} left` : 'Locked'} />)}
                  </ul>
                ) : <p className="text-sm text-muted">Nobody is locked or due in the next 5 days.</p>}
                {due.length > 5 ? <PanelLink to="/admin/users" className="mt-3 inline-block">See all users</PanelLink> : null}
              </Panel>
            </div>
            <div className="reveal grid gap-4 sm:gap-6 lg:grid-cols-3">
              <QuickActions
                order={7}
                actions={[
                  { to: '/admin/users/new', label: 'Create user', icon: UserPlus },
                  { to: '/admin/users', label: 'All users', icon: Users },
                  { to: '/admin/usage', label: 'AI usage', icon: ChartNoAxesColumn },
                  { to: '/admin/complaints', label: 'Complaints', icon: Inbox },
                ]}
              />
              <OpenComplaints complaints={complaints} open={open} order={8} />
              <SystemHealth usage={usage} checkedAt={checkedAt} refreshError={refreshError} order={9} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default AdminOverview
