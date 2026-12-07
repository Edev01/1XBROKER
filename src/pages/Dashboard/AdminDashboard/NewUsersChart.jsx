import { useState } from 'react'
import { Section, Tabs } from '../../../components/ui'
import { DataTable, EmptyGraph } from '../../../features/dashboard/chartParts'
import { SERIES } from '../../../features/dashboard/chartTheme'
import Skyline from '../../../features/dashboard/Skyline'

const RANGES = [
  { id: 'week', label: '7 days' },
  { id: 'month', label: '30 days' },
  { id: 'sixMonths', label: '6 months' },
]

const daysAgo = (count) => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - count)
  return date
}

const short = (date, options) => date.toLocaleDateString('en-GB', options)

/** Periods oldest first: { label, full, start, end }, where `end` is not included. */
const periodsFor = (range) => {
  if (range === 'week') {
    return [6, 5, 4, 3, 2, 1, 0].map((n) => {
      const start = daysAgo(n)
      return { start, end: daysAgo(n - 1), label: short(start, { weekday: 'short' }), full: short(start, { day: 'numeric', month: 'short', year: 'numeric' }) }
    })
  }
  if (range === 'month') {
    return [5, 4, 3, 2, 1, 0].map((n) => {
      const start = daysAgo(n * 5 + 4)
      const last = daysAgo(n * 5)
      const day = { day: 'numeric', month: 'short' }
      return { start, end: daysAgo(n * 5 - 1), label: short(start, day), full: `${short(start, day)} to ${short(last, day)}` }
    })
  }
  const now = new Date()
  return [5, 4, 3, 2, 1, 0].map((n) => {
    const start = new Date(now.getFullYear(), now.getMonth() - n, 1)
    return { start, end: new Date(now.getFullYear(), now.getMonth() - n + 1, 1), label: short(start, { month: 'short' }), full: short(start, { month: 'long', year: 'numeric' }) }
  })
}

/** Accounts created in each period, as towers. */
const NewUsersChart = ({ users }) => {
  const [range, setRange] = useState('month')
  const joined = users.map((u) => new Date(u.joinedAt || NaN).getTime())
  const data = periodsFor(range).map((p) => ({ ...p, value: joined.filter((t) => t >= p.start.getTime() && t < p.end.getTime()).length }))
  const total = data.reduce((sum, d) => sum + d.value, 0)
  const count = (value) => `${value} new user${value === 1 ? '' : 's'}`

  return (
    <Section
      className="h-full"
      title="New users"
      description={`${count(total)} in the last ${RANGES.find((r) => r.id === range).label}`}
      actions={<Tabs label="Period" tabs={RANGES} value={range} onChange={setRange} />}
    >
      {total ? (
        <>
          <Skyline height="h-64" replay={range} colors={[SERIES[2]]} rows={data.map((d) => ({ key: d.full, label: d.label, title: d.full, values: [d.value], lines: [{ text: count(d.value) }] }))} />
          <DataTable caption="New users" head={['Period', 'New users']} rows={data.map((d) => [d.full, d.value])} />
        </>
      ) : <EmptyGraph>Nobody joined in this time</EmptyGraph>}
    </Section>
  )
}

export default NewUsersChart
