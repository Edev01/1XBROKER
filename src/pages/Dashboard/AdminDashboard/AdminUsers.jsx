import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BadgeCheck, CircleX, Gift, Search, UserRound, UserPlus, Users, Wallet } from 'lucide-react'
import { ActionMenu, Badge, Button, Card, EmptyState, Page, PageBar, PageHeader, Pagination, SkeletonBlock, Table } from '../../../components/ui'
import { getAdminDaysLeft } from '../../../utils/subscription'
import { BILLING_ACTIONS } from './billingActions'
import { billingBadge, daysLeftText, formatCount, formatDate } from './userFormat'

const PAGE_SIZE = 10
const ROW_ACTIONS = { complimentary: Gift, mark_paid: BadgeCheck, unpaid: Wallet, cancel: CircleX }

const DaysLeft = ({ user }) => {
  const left = getAdminDaysLeft(user)
  if (user.role === 'admin' || left == null) return <span className="text-muted">No limit</span>
  if (left <= 0) return <Badge tone="danger">Locked</Badge>
  return <span className={left <= 5 ? 'font-medium text-warning' : undefined}>{daysLeftText(left)}</span>
}

const AdminUsers = ({ users, loading, onNavigate, onBillingAction }) => {
  // The dashboard's search box passes what was typed
  const passedTerm = useLocation().state?.term
  const [term, setTerm] = useState(passedTerm || '')
  const [page, setPage] = useState(1)
  const query = term.trim().toLowerCase()
  const found = users.filter((u) => `${u.fullName} ${u.email}`.toLowerCase().includes(query))
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const rows = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const open = (user) => user.id && onNavigate(`/admin/users/${encodeURIComponent(user.id)}`)

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (u) => (
        <span className="min-w-0">
          {u.id ? (
            <Link to={`/admin/users/${encodeURIComponent(u.id)}`} onClick={(e) => e.stopPropagation()} className="rounded-sm font-medium text-ink hover:underline">{u.fullName}</Link>
          ) : <span className="font-medium">{u.fullName}</span>}
          {u.role === 'admin' ? <Badge tone="info" className="ml-2">Admin</Badge> : null}
          <span className="block break-all text-muted">{u.email}</span>
        </span>
      ),
    },
    { key: 'billing', header: 'Billing', render: (u) => { const badge = billingBadge(u); return <Badge tone={badge.tone}>{badge.label}</Badge> } },
    { key: 'days', header: 'Time left', render: (u) => <DaysLeft user={u} /> },
    { key: 'messages', header: 'Messages', align: 'right', render: (u) => formatCount(u.messageCount) },
    { key: 'read', header: 'Read', align: 'right', className: 'md:max-lg:hidden', render: (u) => formatCount(u.normalizedCount) },
    { key: 'ai', header: 'AI requests', align: 'right', className: 'md:max-lg:hidden', render: (u) => formatCount(u.apiHits) },
    { key: 'joined', header: 'Joined', render: (u) => <span className="whitespace-nowrap">{formatDate(u.joinedAt)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      hideLabel: true,
      align: 'right',
      render: (u) => (u.id ? (
        <span className="max-md:ml-auto" onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            label={`Actions for ${u.fullName}`}
            items={[
              { label: 'View details', icon: UserRound, onSelect: () => open(u) },
              ...(u.role === 'admin' ? [] : [null, ...Object.entries(ROW_ACTIONS).map(([action, icon]) => ({
                label: BILLING_ACTIONS[action].label,
                icon,
                danger: BILLING_ACTIONS[action].danger,
                onSelect: () => onBillingAction(u, action),
              }))]),
            ]}
          />
        </span>
      ) : null),
    },
  ]

  return (
    <Page header={<PageHeader overlap icon={Users} title="Users" description={loading ? 'Loading accounts…' : `${users.length} account${users.length === 1 ? '' : 's'}`} />}>
      <PageBar className="mb-8">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-4 top-3.5 size-5 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value)
              setPage(1)
            }}
            placeholder="Search by name or email"
            className="h-12 w-full rounded-full bg-transparent pl-12 pr-3 text-base placeholder:text-muted"
          />
        </label>
        <Button icon={UserPlus} className="!h-12 !rounded-full max-sm:w-full" onClick={() => onNavigate('/admin/users/new')}>Create user</Button>
      </PageBar>

      {loading ? (
        <Card role="status" aria-label="Loading users" className="space-y-5 p-5">{[1, 2, 3, 4, 5].map((n) => <SkeletonBlock key={n} className="h-9" />)}</Card>
      ) : !found.length ? (
        <Card>
          <EmptyState
            icon={Users}
            title={query ? 'No users match your search' : 'No users yet'}
            description={query ? 'Check the spelling, or search by email instead.' : 'Create the first account to get started.'}
            action={query
              ? <Button variant="secondary" onClick={() => setTerm('')}>Clear search</Button>
              : <Button onClick={() => onNavigate('/admin/users/new')}>Create user</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Table caption="Users" columns={columns} rows={rows} rowKey={(u) => u.id || u.email} onRowClick={open} />
          <Pagination page={current} pageCount={pageCount} onChange={setPage} />
        </div>
      )}
    </Page>
  )
}

export default AdminUsers
