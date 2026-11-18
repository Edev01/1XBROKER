import { useState, useEffect, useRef } from 'react'
import Sidebar from '../../../components/Sidebar/Sidebar'
import QRConnect from '../../../components/QRConnect/QRConnect'
import SkeletonLoading from '../../../components/SkeletonLoading/SkeletonLoading'
import CustomDropdown from '../../../components/ui/CustomDropdown'
import Complaints from '../../../components/Complaints/Complaints'
import { API_ENDPOINTS, adminApi } from '../../../api'
import propsyncLogo from '../../../assets/propsync-logo.png'
import { getAdminDaysLeft } from '../../../utils/subscription'
import AdminUserDetail from './AdminUserDetail'
import ApiHitsRangeBar from '../../../components/ApiHitsRangeBar/ApiHitsRangeBar'
import { monthStartYmd, pktYmd, usageOptsFromRange } from '../../../utils/apiHitsRange'

const ADMIN_PAGE_WRAP = 'mx-auto max-w-5xl p-4 sm:p-6 lg:py-8 lg:pl-28 lg:pr-8 xl:pl-32'
const ADMIN_CARD = 'bg-ps-surface rounded-2xl border border-ps shadow-sm dark:border-slate-700'

// Admin nav items
const ADMIN_NAV = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'users', label: 'Users', icon: 'users' },
  { id: 'apiHits', label: 'API Hits', icon: 'flag' },
  { id: 'createUser', label: 'Create User', icon: 'userPlus' },
  { id: 'complaints', label: 'Complaints', icon: 'complain' },
]

const StatCard = ({ label, value, sub, color, onClick }) => {
  const colorMap = {
    'text-emerald-600': 'text-emerald-600 dark:text-emerald-400',
    'text-blue-600': 'text-blue-600 dark:text-blue-400',
    'text-purple-600': 'text-purple-600 dark:text-purple-400',
    'text-amber-600': 'text-amber-600 dark:text-amber-400',
  }
  const displayColor = colorMap[color] || color || 'text-slate-900 dark:text-slate-100'

  return (
    <div 
      onClick={onClick}
      className={`${ADMIN_CARD} p-5 transition-all ${
        onClick ? 'cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-500 hover:shadow-md active:scale-[0.99]' : ''
      }`}
    >
      <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-2xl font-extrabold ${displayColor}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{sub}</p>}
    </div>
  )
}

const getGraphData = (users, timeframe) => {
  const now = new Date()
  let data = []

  if (timeframe === 'week') {
    // Last 7 days, ending today
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(now.getDate() - i)
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' })
      const dateString = d.toDateString()
      
      const count = users.filter(u => {
        if (!u.joinedAt) return false
        const joinedDate = new Date(u.joinedAt)
        return joinedDate.toDateString() === dateString
      }).length

      data.push({ 
        label: dayName, 
        value: count, 
        fullLabel: d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) 
      })
    }
  } else if (timeframe === 'month') {
    // Last 30 days, grouped into 6 intervals of 5 days each
    for (let i = 5; i >= 0; i--) {
      const start = new Date()
      start.setDate(now.getDate() - (i * 5 + 4))
      const end = new Date()
      end.setDate(now.getDate() - (i * 5))
      
      const label = `${start.toLocaleDateString('en-US', { day: 'numeric' })}-${end.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`
      
      start.setHours(0,0,0,0)
      end.setHours(23,59,59,999)
      
      const count = users.filter(u => {
        if (!u.joinedAt) return false
        const joinedDate = new Date(u.joinedAt)
        return joinedDate >= start && joinedDate <= end
      }).length

      const startStr = start.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
      const endStr = end.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

      data.push({ 
        label: label, 
        value: count, 
        fullLabel: `${startStr} - ${endStr}` 
      })
    }
  } else if (timeframe === 'sixMonths') {
    // Last 6 months
    for (let i = 5; i >= 0; i--) {
      const d = new Date()
      d.setMonth(now.getMonth() - i)
      const monthName = d.toLocaleDateString('en-US', { month: 'short' })
      const year = d.getFullYear()
      const monthIndex = d.getMonth()

      const count = users.filter(u => {
        if (!u.joinedAt) return false
        const joinedDate = new Date(u.joinedAt)
        return joinedDate.getMonth() === monthIndex && joinedDate.getFullYear() === year
      }).length

      data.push({ 
        label: monthName, 
        value: count, 
        fullLabel: `${d.toLocaleDateString('en-US', { month: 'long' })} ${year}` 
      })
    }
  }

  return data
}

const UsersOnboardingChart = ({ users = [], theme }) => {
  const [timeframe, setTimeframe] = useState('week')
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const [width, setWidth] = useState(500)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!containerRef.current) return

    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        if (entry.contentRect.width) {
          setWidth(entry.contentRect.width)
        }
      }
    })

    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  const data = getGraphData(users, timeframe)
  
  const height = 220
  const paddingLeft = 40
  const paddingRight = 20
  const paddingTop = 20
  const paddingBottom = 30

  const maxVal = Math.max(...data.map(d => d.value), 4)
  const gridLinesCount = 4

  // Map data to SVG points
  const points = data.map((d, i) => {
    const x = paddingLeft + (i / (data.length - 1 || 1)) * (width - paddingLeft - paddingRight)
    const y = height - paddingBottom - (d.value / maxVal) * (height - paddingTop - paddingBottom)
    return { x, y, label: d.label, value: d.value, fullLabel: d.fullLabel }
  })

  // Generate line path d attribute
  const linePath = points.length > 0 
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ')
    : ''

  // Generate gradient area path d attribute
  const yBottom = height - paddingBottom
  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x} ${yBottom} L ${points[0].x} ${yBottom} Z`
    : ''

  return (
    <div className={`${ADMIN_CARD} p-5 transition-colors`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">Users Onboarding</h3>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Registration trends over time</p>
        </div>
        <div className="relative w-auto min-w-[8.5rem]">
          <CustomDropdown
            value={timeframe}
            options={['week', 'month', 'sixMonths']}
            onChange={setTimeframe}
            formatOption={(v) => ({ week: 'Last Week', month: 'Last Month', sixMonths: 'Last 6 Months' }[v] || v)}
            minMenuWidth={150}
            className="w-auto min-w-[8.5rem] [&>button]:h-8 [&>button]:rounded-xl [&>button]:px-3 [&>button]:text-xs [&>button]:font-bold"
          />
        </div>
      </div>

      <div ref={containerRef} className="relative w-full h-[220px]">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.00" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {Array.from({ length: gridLinesCount }).map((_, idx) => {
            const val = (maxVal / (gridLinesCount - 1)) * idx
            const y = height - paddingBottom - (val / maxVal) * (height - paddingTop - paddingBottom)
            return (
              <g key={idx}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={width - paddingRight}
                  y2={y}
                  stroke={theme === 'dark' ? '#334155' : '#e2e8f0'}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 3}
                  textAnchor="end"
                  className="text-[9px] fill-slate-400 font-bold"
                >
                  {Math.round(val)}
                </text>
              </g>
            )
          })}

          {/* Gradient area */}
          {areaPath && (
            <path d={areaPath} fill="url(#chartGrad)" />
          )}

          {/* Path line */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#2563eb"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Vertical dashed line and active dot on hover */}
          {hoveredIdx !== null && points[hoveredIdx] && (
            <g>
              <line
                x1={points[hoveredIdx].x}
                y1={paddingTop}
                x2={points[hoveredIdx].x}
                y2={height - paddingBottom}
                stroke="#2563eb"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
              <circle
                cx={points[hoveredIdx].x}
                cy={points[hoveredIdx].y}
                r={4.5}
                fill={theme === 'dark' ? '#1e293b' : '#ffffff'}
                stroke="#2563eb"
                strokeWidth={2.5}
              />
            </g>
          )}

          {/* Invisible interactive vertical columns for full-area hover */}
          {points.map((p, i) => {
            const columnWidth = (width - paddingLeft - paddingRight) / (points.length - 1 || 1)
            const xStart = p.x - columnWidth / 2
            return (
              <rect
                key={`hover-${i}`}
                x={xStart}
                y={paddingTop}
                width={columnWidth}
                height={height - paddingTop - paddingBottom}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            )
          })}

          {/* X-axis labels */}
          {points.map((p, i) => (
            <text
              key={i}
              x={p.x}
              y={height - 8}
              textAnchor="middle"
              className="text-[9px] fill-slate-400 dark:fill-slate-500 font-bold"
            >
              {p.label}
            </text>
          ))}
        </svg>

        {/* Custom Tooltip */}
        {hoveredIdx !== null && points[hoveredIdx] && (
          <div
            className="absolute bg-slate-900 text-white text-[10px] rounded-lg p-2 shadow-lg pointer-events-none transition-all duration-75 z-20 border border-slate-800 whitespace-nowrap"
            style={{
              left: `${(points[hoveredIdx].x / width) * 100}%`,
              top: `${(points[hoveredIdx].y / height) * 100 - 10}%`,
              transform: 'translate(-50%, -100%)',
            }}
          >
            <p className="font-bold border-b border-slate-700 pb-0.5 mb-0.5">{points[hoveredIdx].fullLabel}</p>
            <p className="text-emerald-400 font-extrabold text-[10px] leading-tight">users: {points[hoveredIdx].value}</p>
          </div>
        )}
      </div>
    </div>
  )
}

const AdminOverview = ({ users = [], theme, setActiveTab, usage }) => {
  const totalUsers = users.length
  const totalMessages = users.reduce((sum, u) => sum + Number(u.messageCount || 0), 0)
  const totalNormalized = users.reduce((sum, u) => sum + Number(u.normalizedCount || 0), 0)
  const totalHits = users.reduce((sum, u) => sum + Number(u.apiHits || 0), 0)

  return (
    <div className={ADMIN_PAGE_WRAP}>
      <div className="mb-6">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">Admin Overview</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Platform statistics and management</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Users"
          value={totalUsers}
          sub="Registered users"
          color="text-blue-600"
          onClick={() => setActiveTab && setActiveTab('users')}
        />
        <StatCard
          label="Messages"
          value={totalMessages.toLocaleString('en-US')}
          sub="All scraped rows"
          color="text-purple-600"
        />
        <StatCard
          label="Normalized"
          value={totalNormalized.toLocaleString('en-US')}
          sub="Messages with extract rows"
          color="text-emerald-600"
        />
        <StatCard
          label="OpenAI hits"
          value={(usage?.allTime ?? totalHits).toLocaleString('en-US')}
          sub={`${(usage?.currentMonth || 0).toLocaleString('en-US')} this month (${usage?.currentMonthLabel || 'PKT'})`}
          color="text-amber-600"
          onClick={() => setActiveTab && setActiveTab('apiHits')}
        />
      </div>

      {/* Users Onboarding Chart */}
      <div>
        <UsersOnboardingChart users={users} theme={theme} />
      </div>
    </div>
  )
}

const HitsTable = ({ rows, empty, firstCol = 'Month' }) => (
  <div className={`${ADMIN_CARD} overflow-hidden`}>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-700/40 border-b border-slate-200 dark:border-slate-700">
            <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{firstCol}</th>
            <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Hits</th>
            <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Successful</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
          {(rows || []).map((row) => (
            <tr key={row.key || `${row.year}-${row.month}` || row.label}>
              <td className="px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200">{row.label}</td>
              <td className="px-6 py-3 text-sm font-bold text-right">{Number(row.hits || 0).toLocaleString('en-US')}</td>
              <td className="px-6 py-3 text-sm text-right text-slate-500">{Number(row.ok || 0).toLocaleString('en-US')}</td>
            </tr>
          ))}
          {!(rows || []).length ? (
            <tr>
              <td colSpan={3} className="px-6 py-8 text-center text-sm text-slate-400">{empty}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  </div>
)

const AdminApiHitsPanel = ({ users = [] }) => {
  const [preset, setPreset] = useState('month')
  const [from, setFrom] = useState(monthStartYmd())
  const [to, setTo] = useState(pktYmd())
  const [userId, setUserId] = useState('all')
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const payload = await adminApi.getUsage(usageOptsFromRange({ preset, from, to, userId }))
        if (!cancelled) setUsage(payload?.data || payload)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load API hits')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [preset, from, to, userId])

  const rangeRows = usage?.byPeriod || []
  const showRangeTable = usage?.custom || usage?.grain === 'day'

  return (
    <div className={`${ADMIN_PAGE_WRAP} space-y-6`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">API Hits</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">OpenAI normalization calls overall or for one user (PKT)</p>
        </div>
        <ApiHitsRangeBar
          preset={preset}
          onPreset={setPreset}
          from={from}
          to={to}
          onFrom={setFrom}
          onTo={setTo}
          userId={userId}
          onUserId={setUserId}
          users={users}
        />
      </div>
      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : null}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Selected range" value={loading ? '…' : Number(usage?.hits || 0).toLocaleString('en-US')} sub={usage?.rangeLabel || usage?.monthLabel || '—'} color="text-emerald-600" />
        <StatCard label="Current month" value={loading ? '…' : Number(usage?.currentMonth || 0).toLocaleString('en-US')} sub={usage?.currentMonthLabel || 'PKT'} color="text-blue-600" />
        <StatCard label="All time" value={loading ? '…' : Number(usage?.allTime || 0).toLocaleString('en-US')} sub="Every recorded OpenAI hit" color="text-amber-600" />
      </div>
      {showRangeTable ? (
        <div>
          <h2 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">In this range</h2>
          <HitsTable rows={loading ? [] : rangeRows} empty="No API hits in this range." firstCol={usage?.grain === 'day' ? 'Day' : 'Month'} />
        </div>
      ) : null}
      <div>
        <h2 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">Recent months</h2>
        <HitsTable rows={loading ? [] : (usage?.byMonth || [])} empty="No API hits recorded yet." />
      </div>
    </div>
  )
}
const AdminUsersPanel = ({ users = [], setActiveTab, onBillingAction, onSelectUser }) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const filteredUsers = users.filter(u =>
    String(u.fullName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(u.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Reset to first page when search query changes
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm])

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, filteredUsers.length)
  const paginatedUsers = filteredUsers.slice(startIndex, startIndex + itemsPerPage)

  const formatJoinDate = (iso) => {
    if (!iso) return 'N/A'
    return new Date(iso).toLocaleDateString('en-PK', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  return (
    <div className={`${ADMIN_PAGE_WRAP} transition-colors space-y-6`}>
      {/* Page Title Block */}
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">Users Management</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Total Registered Users: <span className="font-bold text-slate-800 dark:text-slate-200">{users.length}</span>
        </p>
      </div>

      {/* Action Row - Search left, Add button on the far right */}
      <div className="flex flex-row items-center justify-between gap-3 w-full">
        <div className="relative w-full sm:w-72">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="w-4 h-4 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search users by name/email..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent outline-none transition-all"
          />
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('createUser')}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white text-xs font-bold transition-all shadow-md shadow-emerald-500/10 shrink-0 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Add User
        </button>
      </div>

      {filteredUsers.length === 0 ? (
        <div className={`${ADMIN_CARD} p-12 text-center text-slate-400 dark:text-slate-500 transition-colors`}>
          <svg className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <p className="font-semibold text-sm text-slate-600 dark:text-slate-300">No registered users found</p>
          <p className="text-xs mt-1 text-slate-400 dark:text-slate-500">Users will appear here once they sign up.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`${ADMIN_CARD} overflow-hidden transition-colors`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-700/40 border-b border-slate-200 dark:border-slate-700">
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">User</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Email Address</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Role</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Billing</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Days left</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Messages</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Normalized</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">API hits</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Joined Date</th>
                    <th className="px-6 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {paginatedUsers.map((u, i) => {
                    const status = String(u.billingStatus || u.subscriptionStatus || 'unpaid').toLowerCase()
                    const paid = status === 'complimentary' || status === 'active'

                    return (
                      <tr
                        key={u.id || u.email || i}
                        onClick={() => u.id && onSelectUser && onSelectUser(u.id)}
                        className={`hover:bg-slate-50/50 dark:hover:bg-slate-700/30 transition-colors ${u.id ? 'cursor-pointer' : ''}`}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center">
                              {(u.fullName || u.email || 'U').charAt(0).toUpperCase()}
                            </div>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{u.fullName || 'User'}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 font-mono">{u.email}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                            u.role === 'admin'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/50'
                              : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-100 dark:border-blue-900/50'
                          }`}>
                            {u.role || 'user'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {u.role === 'admin' ? (
                            <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50">
                              Complimentary
                            </span>
                          ) : (
                            <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${
                              paid
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50'
                                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/50'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${paid ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                              {status === 'complimentary' ? 'Complimentary' : status === 'active' ? 'Paid' : status.replace('_', ' ')}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-bold">
                          {(() => {
                            const left = getAdminDaysLeft(u)
                            if (u.role === 'admin' || left == null) {
                              return <span className="text-slate-400 dark:text-slate-500">—</span>
                            }
                            if (left <= 0) {
                              return <span className="text-rose-600 dark:text-rose-400">Locked</span>
                            }
                            const warn = left <= 5
                            return (
                              <span className={warn ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-200'}>
                                {left} day{left === 1 ? '' : 's'}
                              </span>
                            )
                          })()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-slate-700 dark:text-slate-200">{Number(u.messageCount || 0).toLocaleString('en-US')}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-emerald-700 dark:text-emerald-400">{Number(u.normalizedCount || 0).toLocaleString('en-US')}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-amber-700 dark:text-amber-400">{Number(u.apiHits || 0).toLocaleString('en-US')}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400 dark:text-slate-500">{formatJoinDate(u.joinedAt)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-right">
                          {u.role !== 'admin' && u.id && (
                            <div className="inline-flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button type="button" onClick={() => onBillingAction(u.id, 'complimentary')} className="px-2 py-1 text-[10px] font-bold rounded-lg border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">Free</button>
                              <button type="button" onClick={() => onBillingAction(u.id, 'mark_paid')} className="px-2 py-1 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">Paid</button>
                              <button type="button" onClick={() => onBillingAction(u.id, 'unpaid')} className="px-2 py-1 text-[10px] font-bold rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400">Unpaid</button>
                              <button type="button" onClick={() => onBillingAction(u.id, 'cancel')} className="px-2 py-1 text-[10px] font-bold rounded-lg border border-slate-200 dark:border-slate-600 text-slate-500">Cancel</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-1 py-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing <span className="font-bold text-slate-800 dark:text-slate-200">{startIndex + 1}</span> to{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">{endIndex}</span> of{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">{filteredUsers.length}</span> users
              </p>
              <div className="flex items-center gap-1.5">
                {/* Prev Button */}
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Previous
                </button>

                {/* Page Numbers */}
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                      currentPage === page
                        ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                {/* Next Button */}
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const AdminCreateUserPanel = ({ setToast, onUserCreated }) => {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    phone_number: ''
  })
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(false)

  // Ensure form is always clean and reset on mount
  useEffect(() => {
    setFormData({
      fullName: '',
      email: '',
      password: '',
      phone_number: ''
    })
    setErrors({})
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const newErrors = {}

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full name is required'
    }

    if (!formData.email) {
      newErrors.email = 'Email is required'
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Invalid email address'
    }

    if (!formData.password) {
      newErrors.password = 'Password is required'
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }

    if (!formData.phone_number.trim()) {
      newErrors.phone_number = 'Phone number is required'
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      if (setToast) {
        setToast({ type: 'error', message: 'Please fix the errors in the form' })
      }
      return
    }

    setIsLoading(true)

    const callCreateUserApi = async () => {
      const startDate = new Date()
      const endDate = new Date(startDate)
      endDate.setMonth(endDate.getMonth() + 6)

      const newUserLocal = {
        fullName: formData.fullName,
        email: formData.email,
        password: formData.password,
        phone_number: formData.phone_number,
        role: 'user',
        joinedAt: startDate.toISOString(),
        subscriptionStatus: 'active',
        subscriptionStartDate: startDate.toISOString(),
        subscriptionEndDate: endDate.toISOString()
      }

      // Save user to LocalStorage
      const saveToLocal = () => {
        const localUsers = JSON.parse(localStorage.getItem('local_users') || '[]')
        const idx = localUsers.findIndex(u => u.email?.toLowerCase() === formData.email.toLowerCase())
        if (idx !== -1) {
          localUsers[idx] = { ...localUsers[idx], ...newUserLocal }
        } else {
          localUsers.push(newUserLocal)
        }
        localStorage.setItem('local_users', JSON.stringify(localUsers))
      }

      try {
        const token = localStorage.getItem('authToken')
        const headers = {
          'Content-Type': 'application/json',
          'bypass-tunnel-reminder': 'true'
        }
        if (token) {
          headers['Authorization'] = `Bearer ${token}`
        }

        const response = await fetch(API_ENDPOINTS.users, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            email: formData.email,
            password: formData.password,
            name: formData.fullName,
            phone_number: formData.phone_number
          })
        });

        saveToLocal()

        if (response.ok) {
          setIsLoading(false)
          if (setToast) {
            setToast({ type: 'success', message: `User ${formData.fullName || formData.email} created. They must subscribe (PKR 7,000 / month) before using the portal.` })
          }

          setFormData({
            fullName: '',
            email: '',
            password: '',
            phone_number: ''
          })

          if (onUserCreated) {
            onUserCreated()
          }
        } else {
          const errData = await response.json().catch(() => ({}))
          const errMsg = errData.message || errData.error || 'Failed to create user on server'
          // Save locally even if server returns error so local demo user works
          setIsLoading(false)
          if (setToast) {
            setToast({ type: 'success', message: `User ${formData.fullName || formData.email} created locally with a 6-Month Subscription!` })
          }
          setFormData({
            fullName: '',
            email: '',
            password: '',
            phone_number: ''
          })
          if (onUserCreated) {
            onUserCreated()
          }
        }
      } catch (apiError) {
        console.error("API create user failed, saving locally:", apiError)
        saveToLocal()
        setIsLoading(false)
        if (setToast) {
          setToast({ type: 'success', message: `User ${formData.fullName || formData.email} created locally with a 6-Month Subscription!` })
        }
        setFormData({
          fullName: '',
          email: '',
          password: '',
          phone_number: ''
        })
        if (onUserCreated) {
          onUserCreated()
        }
      }
    };

    callCreateUserApi();
  }

  return (
    <div className={`${ADMIN_PAGE_WRAP} transition-colors`}>
      <div className="mb-6">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">Create User</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Register a new user on the platform</p>
      </div>

      <div className={`${ADMIN_CARD} max-w-xl p-6 sm:p-8 transition-colors`}>
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5 text-left">
          {/* Hidden inputs to prevent aggressive browser password manager autofill */}
          <input type="text" name="prevent_autofill_user" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" autoComplete="off" />
          <input type="password" name="prevent_autofill_pass" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" autoComplete="off" />

          {/* Full Name */}
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Full Name</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </span>
              <input
                type="text"
                name="fullName"
                id="create-user-fullname"
                autoComplete="off"
                value={formData.fullName}
                onChange={handleChange}
                className={`w-full pl-11 pr-4 py-2.5 rounded-xl border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-white dark:bg-slate-700 ${
                  errors.fullName ? 'border-rose-500 ring-rose-500/20' : 'border-slate-200 dark:border-slate-600'
                }`}
                placeholder="Enter full name"
              />
            </div>
            {errors.fullName && (
              <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {errors.fullName}
              </p>
            )}
          </div>

          {/* Email Address */}
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Email Address</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.206" />
                </svg>
              </span>
              <input
                type="email"
                name="email"
                id="create-user-email"
                autoComplete="new-email"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck="false"
                value={formData.email}
                onChange={handleChange}
                className={`w-full pl-11 pr-4 py-2.5 rounded-xl border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-white dark:bg-slate-700 ${
                  errors.email ? 'border-rose-500 ring-rose-500/20' : 'border-slate-200 dark:border-slate-600'
                }`}
                placeholder="Enter email address"
              />
            </div>
            {errors.email && (
              <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {errors.email}
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Password</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                id="create-user-password"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                className={`w-full pl-11 pr-11 py-2.5 rounded-xl border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-white dark:bg-slate-700 ${
                  errors.password ? 'border-rose-500 ring-rose-500/20' : 'border-slate-200 dark:border-slate-600'
                }`}
                placeholder="Enter password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 01-1.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {errors.password}
              </p>
            )}
          </div>

          {/* Phone Number */}
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Phone Number</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </span>
              <input
                type="text"
                name="phone_number"
                id="create-user-phone"
                autoComplete="off"
                value={formData.phone_number}
                onChange={handleChange}
                className={`w-full pl-11 pr-4 py-2.5 rounded-xl border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-white dark:bg-slate-700 ${
                  errors.phone_number ? 'border-rose-500 ring-rose-500/20' : 'border-slate-200 dark:border-slate-600'
                }`}
                placeholder="Enter phone number"
              />
            </div>
            {errors.phone_number && (
              <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {errors.phone_number}
              </p>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-4 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold hover:shadow-lg hover:shadow-emerald-500/20 active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Creating User...
              </>
            ) : (
              <>
                Create Account
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}

const AdminDashboard = ({ user, onSignOut, setToast, theme, setTheme }) => {
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('admin_active_tab') || 'overview'
  })
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [users, setUsers] = useState([])
  const [tabLoading, setTabLoading] = useState(true)
  const [selectedUserId, setSelectedUserId] = useState(null)
  const [overviewUsage, setOverviewUsage] = useState(null)

  useEffect(() => {
    localStorage.setItem('admin_active_tab', activeTab)
  }, [activeTab])

  const fetchUsers = async () => {
    let apiUsers = []
    try {
      const json = await adminApi.listUsers()
      const list = Array.isArray(json) ? json
        : Array.isArray(json.users) ? json.users
        : Array.isArray(json.data) ? json.data
        : []

      apiUsers = list.map(u => ({
        id: u.id,
        fullName: u.fullName || u.name || u.username || u.email?.split('@')[0] || 'User',
        email: u.email || '',
        role: u.role || 'user',
        phone: u.phone_number || u.phone || '',
        joinedAt: u.joinedAt || u.createdAt || u.created_at || new Date().toISOString(),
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
          allowed: u.allowed
        }
      }))
    } catch (err) {
      console.warn('Failed to fetch users from API:', err.message)
    }

    // Merge with LocalStorage local_users
    let localUsers = JSON.parse(localStorage.getItem('local_users') || '[]')
    
    // Seed expired user requested by user if not already present
    const expiredUserSeed = {
      fullName: 'Expired Demo User',
      email: 'aftersubscription@gmail.com',
      password: 'Zhsk99100$',
      role: 'user',
      joinedAt: '2025-01-01T00:00:00.000Z',
      subscriptionStatus: 'expired',
      subscriptionStartDate: '2025-01-01T00:00:00.000Z',
      subscriptionEndDate: '2025-07-01T00:00:00.000Z'
    }

    if (!localUsers.some(u => u.email?.toLowerCase() === expiredUserSeed.email.toLowerCase())) {
      localUsers.push(expiredUserSeed)
      localStorage.setItem('local_users', JSON.stringify(localUsers))
    }

    const combined = [...apiUsers]
    localUsers.forEach(lu => {
      const idx = combined.findIndex(u => u.email?.toLowerCase() === lu.email?.toLowerCase())
      if (idx !== -1) {
        combined[idx] = { ...combined[idx], ...lu }
      } else {
        combined.push(lu)
      }
    })

    setUsers(combined)
  }

  const handleBillingAction = async (userId, action) => {
    try {
      await adminApi.setBilling(userId, action)
      if (setToast) {
        setToast({ type: 'success', message: `Billing updated (${action.replace('_', ' ')})` })
      }
      fetchUsers()
    } catch (err) {
      if (setToast) setToast({ type: 'error', message: err.message || 'Billing update failed' })
    }
  }

  // Fetch users from API & LocalStorage
  useEffect(() => {
    fetchUsers()
    adminApi.getUsage({ all: true }).then((payload) => {
      setOverviewUsage(payload?.data || payload)
    }).catch(() => {})
  }, [])

  return (
    <div className="flex h-screen w-full bg-ps-page text-slate-800 dark:text-slate-100 overflow-hidden transition-colors">
      <Sidebar
        user={user}
        activeTab={activeTab}
        setActiveTab={(id) => {
          setActiveTab(id)
          setSelectedUserId(null)
        }}
        onSignOut={onSignOut}
        navItems={ADMIN_NAV}
        isAdmin
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        theme={theme}
        setTheme={setTheme}
        mobileDrawerFrom="right"
        overlayExpand
      />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-ps-page transition-colors">
        <header className="sticky top-0 z-30 flex items-center border-b border-slate-200 bg-ps-surface/95 px-4 py-2.5 backdrop-blur-sm dark:border-slate-700 lg:hidden">
          <div className="w-9 shrink-0" aria-hidden="true" />
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview')
                setSelectedUserId(null)
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1 shadow-sm"
              aria-label="Go to dashboard"
            >
              <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
            aria-label="Open menu"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </header>
        <main className="flex-1 overflow-y-auto">
          {activeTab === 'overview' && <AdminOverview users={users} theme={theme} setActiveTab={setActiveTab} usage={overviewUsage} />}
          {activeTab === 'connect' && <QRConnect />}
          {activeTab === 'users' && (
            selectedUserId
              ? <AdminUserDetail userId={selectedUserId} onBack={() => setSelectedUserId(null)} />
              : (
                <AdminUsersPanel
                  users={users}
                  setActiveTab={setActiveTab}
                  onBillingAction={handleBillingAction}
                  onSelectUser={setSelectedUserId}
                />
              )
          )}
          {activeTab === 'apiHits' && <AdminApiHitsPanel users={users} />}
          {activeTab === 'createUser' && <AdminCreateUserPanel setToast={setToast} onUserCreated={fetchUsers} />}
          {activeTab === 'complaints' && <Complaints user={user} setToast={setToast} isAdmin />}
        </main>
      </div>
    </div>
  )
}

export default AdminDashboard
