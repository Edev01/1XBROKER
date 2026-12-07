import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Badge, Page, PageHeader, Section, StatStrip } from '../../../components/ui'
import { getAdminDaysLeft } from '../../../utils/subscription'
import NewUsersChart from './NewUsersChart'
import { billingBadge, daysLeftText } from './userFormat'

const sum = (users, key) => users.reduce((total, user) => total + Number(user[key] || 0), 0)

/** People who are locked out, or will be within five days. */
const needsPayment = (users) => users
  .map((user) => ({ user, left: getAdminDaysLeft(user) }))
  .filter(({ left }) => left != null && left <= 5)
  .sort((a, b) => a.left - b.left)

const AdminOverview = ({ users, usage, loading }) => {
  const due = needsPayment(users)
  return (
    <Page className="space-y-6">
      <PageHeader title="Overview" description="How Datalou is being used." />
      <StatStrip
        loading={loading}
        items={[
          { label: 'Users', value: users.length, note: 'All accounts' },
          { label: 'Messages saved', value: sum(users, 'messageCount'), note: 'From WhatsApp' },
          { label: 'Messages read', value: sum(users, 'normalizedCount'), note: 'Checked for listings' },
          { label: 'AI requests', value: usage?.allTime ?? sum(users, 'apiHits'), note: usage ? `${Number(usage.currentMonth || 0).toLocaleString('en-US')} this month` : 'All time' },
        ]}
      />
      {loading ? null : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <NewUsersChart users={users} />
          <Section title="Payments to follow up" description={due.length ? 'Locked, or due within 5 days' : undefined} className="self-start">
            {due.length ? (
              <ul className="-mx-2">
                {due.slice(0, 6).map(({ user, left }) => {
                  const badge = billingBadge(user)
                  return (
                    <li key={user.id}>
                      <Link to={`/admin/users/${encodeURIComponent(user.id)}`} className="flex items-center gap-3 rounded-md px-2 py-2.5 hover:bg-canvas">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{user.fullName}</span>
                          <span className="text-xs text-muted">{left > 0 ? `${daysLeftText(left)} left` : 'Locked'}</span>
                        </span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="text-sm text-muted">Nobody is locked or due in the next 5 days.</p>}
            {due.length > 6 ? <Link to="/admin/users" className="mt-3 inline-block rounded-sm text-sm font-medium text-link hover:underline">See all users</Link> : null}
          </Section>
        </div>
      )}
    </Page>
  )
}

export default AdminOverview
