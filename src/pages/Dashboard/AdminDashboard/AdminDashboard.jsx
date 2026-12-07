import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ChartNoAxesColumn, Inbox, LayoutDashboard, UserPlus, Users } from 'lucide-react'
import AppShell from '../../../components/layout/AppShell'
import { Button, ConfirmDialog, Notice, Page } from '../../../components/ui'
import Complaints from '../../../components/Complaints/Complaints'
import { adminApi, complaintsApi } from '../../../api'
import AdminCreateUser from './AdminCreateUser'
import AdminOverview from './AdminOverview'
import AdminUsage from './AdminUsage'
import AdminUserDetail from './AdminUserDetail'
import AdminUsers from './AdminUsers'
import { BILLING_ACTIONS } from './billingActions'

const ADMIN_NAV = [
  [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Users', icon: Users, end: true },
    { to: '/admin/users/new', label: 'Create user', icon: UserPlus },
  ],
  [
    { to: '/admin/usage', label: 'Usage', icon: ChartNoAxesColumn },
    { to: '/admin/complaints', label: 'Complaints', icon: Inbox },
  ],
]

const REFRESH_MS = 2 * 60 * 1000

const mapUser = (u) => ({
  id: u.id,
  fullName: u.fullName || u.name || u.username || u.email?.split('@')[0] || 'User',
  email: u.email || '',
  role: u.role || 'user',
  phone: u.phone_number || u.phone || '',
  joinedAt: u.joinedAt || u.createdAt || u.created_at || '',
  messageCount: Number(u.message_count || 0),
  normalizedCount: Number(u.normalized_count || 0),
  listingCount: Number(u.listing_count || 0),
  apiHits: Number(u.api_hits || 0),
  chatCount: Number(u.chat_count || 0),
  monitoredChats: Number(u.monitored_chats || 0),
  subscriptionStatus: u.billing_status || u.subscriptionStatus || 'unpaid',
  billingStatus: u.billing_status || u.subscriptionStatus || 'unpaid',
  subscriptionStartDate: u.subscriptionStartDate,
  subscriptionEndDate: u.current_period_end || u.grace_until || u.subscriptionEndDate,
  lastPaidAt: u.last_paid_at,
  graceUntil: u.grace_until,
  daysLeft: u.days_left ?? u.daysLeft ?? null,
  billing: u.billing || {
    status: u.billing_status,
    graceUntil: u.grace_until,
    currentPeriodEnd: u.current_period_end,
    daysLeft: u.days_left ?? u.daysLeft ?? null,
    paywall: u.paywall,
    allowed: u.allowed,
  },
})

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/admin/users': 'Users',
  '/admin/users/new': 'Create user',
  '/admin/usage': 'Usage',
  '/admin/complaints': 'Complaints',
}

const AdminDashboard = ({ user, onSignOut, setToast, theme, onToggleTheme }) => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const path = pathname.replace(/(.)\/+$/, '$1')
  const detailId = path in PAGE_TITLES ? null : path.match(/^\/admin\/users\/([^/]+)$/)?.[1]
  const title = PAGE_TITLES[path] || (detailId ? 'User details' : '')

  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(true)
  const [usersError, setUsersError] = useState('')
  const [checkedAt, setCheckedAt] = useState(0)
  const [overviewUsage, setOverviewUsage] = useState(undefined) // undefined while loading, null when unavailable
  const [complaints, setComplaints] = useState(undefined)
  const [pending, setPending] = useState(null)
  const [saving, setSaving] = useState(false)
  const mainRef = useRef(null)

  const fetchUsers = async () => {
    try {
      const json = await adminApi.listUsers()
      const list = [json, json?.users, json?.data].find(Array.isArray) || []
      setUsers(list.map(mapUser))
      setUsersError('')
      setCheckedAt(Date.now())
    } catch (err) {
      setUsersError(err.message || 'Could not load users')
    } finally {
      setUsersLoading(false)
    }
  }

  // The figures keep themselves up to date while the dashboard is open
  const onDashboard = path === '/dashboard'
  useEffect(() => {
    const keep = (value) => value ?? null
    const refresh = () => {
      if (document.hidden) return
      fetchUsers()
      if (!onDashboard) return
      adminApi.getUsage({ all: true }).then((payload) => setOverviewUsage(payload?.data || payload)).catch(() => setOverviewUsage(keep))
      complaintsApi.list().then((payload) => setComplaints([payload?.data, payload].find(Array.isArray) || null)).catch(() => setComplaints(keep))
    }
    refresh()
    if (!onDashboard) return undefined
    const timer = setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [onDashboard])

  useEffect(() => {
    document.title = title ? `${title} | Datalou admin` : 'Datalou admin'
  }, [title])

  // Each page starts at the top
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [path])

  const confirmBilling = async () => {
    setSaving(true)
    try {
      await adminApi.setBilling(pending.user.id, pending.action)
      setToast({ type: 'success', message: `${BILLING_ACTIONS[pending.action].done}: ${pending.user.fullName}` })
      setPending(null)
      fetchUsers()
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Billing was not changed' })
    } finally {
      setSaving(false)
    }
  }

  if (!title) return <Navigate to="/dashboard" replace />

  const action = pending ? BILLING_ACTIONS[pending.action] : null
  const needsUsers = onDashboard || path === '/admin/users'

  return (
    <AppShell home="/dashboard" groups={ADMIN_NAV} user={user} theme={theme} onToggleTheme={onToggleTheme} onSignOut={onSignOut}>
      <main ref={mainRef} id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
        {needsUsers && usersError && !users.length ? (
          <Page>
            <Notice tone="danger" title="Users could not be loaded" action={<Button size="sm" variant="secondary" onClick={fetchUsers}>Try again</Button>}>{usersError}</Notice>
          </Page>
        ) : null}
        {onDashboard && (!usersError || users.length) ? (
          <AdminOverview user={user} users={users} usage={overviewUsage} complaints={complaints} loading={usersLoading} checkedAt={checkedAt} refreshError={usersError} />
        ) : null}
        {path === '/admin/users' && (!usersError || users.length) ? (
          <AdminUsers
            users={users}
            loading={usersLoading}
            onNavigate={navigate}
            onBillingAction={(target, nextAction) => setPending({ user: target, action: nextAction })}
          />
        ) : null}
        {detailId ? <AdminUserDetail key={detailId} userId={decodeURIComponent(detailId)} setToast={setToast} onBillingChanged={fetchUsers} /> : null}
        {path === '/admin/usage' ? <AdminUsage users={users} /> : null}
        {path === '/admin/users/new' ? <AdminCreateUser setToast={setToast} onUserCreated={fetchUsers} /> : null}
        {path === '/admin/complaints' ? <Complaints user={user} setToast={setToast} isAdmin /> : null}
      </main>
      <ConfirmDialog
        open={Boolean(pending)}
        title={action?.title(pending.user.fullName)}
        description={action?.description}
        confirmLabel={action?.label}
        danger={action?.danger}
        loading={saving}
        onConfirm={confirmBilling}
        onCancel={() => setPending(null)}
      />
    </AppShell>
  )
}

export default AdminDashboard
