import { useState } from 'react'
import { motion } from 'framer-motion'
import { Section, Tabs } from '../../../components/ui'
import { DURATION, EASE } from '../../../lib/motion'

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

/** Highest axis value: a round number that splits into four whole steps. */
const axisTop = (max) => {
  if (max <= 4) return 4
  const step = max / 4
  const unit = 10 ** Math.floor(Math.log10(step))
  return Math.ceil([1, 2, 5, 10].find((m) => m * unit >= step) * unit) * 4
}

/** Accounts created in each period, as columns. */
const NewUsersChart = ({ users }) => {
  const [range, setRange] = useState('month')
  const [active, setActive] = useState(null)
  const joined = users.map((u) => new Date(u.joinedAt || NaN).getTime())
  const data = periodsFor(range).map((p) => ({ ...p, value: joined.filter((t) => t >= p.start.getTime() && t < p.end.getTime()).length }))
  const top = axisTop(Math.max(...data.map((d) => d.value)))
  const total = data.reduce((sum, d) => sum + d.value, 0)
  const count = (value) => `${value} new user${value === 1 ? '' : 's'}`

  return (
    <Section
      className="h-full"
      title="New users"
      description={`${count(total)} in the last ${RANGES.find((r) => r.id === range).label}`}
      actions={<Tabs label="Period" tabs={RANGES} value={range} onChange={setRange} />}
    >
      <div className="relative h-56 pl-9">
        {[4, 3, 2, 1, 0].map((line) => (
          <div key={line} className="absolute inset-x-0 flex items-center" style={{ bottom: `calc(1.75rem + ${line / 4} * (100% - 2.5rem))`, height: 0 }} aria-hidden="true">
            <span className="w-7 text-right text-xs tabular-nums text-muted">{(top / 4) * line}</span>
            <span className="ml-2 flex-1 border-t border-line" />
          </div>
        ))}
        <ul className="relative flex h-full" onMouseLeave={() => setActive(null)}>
          {data.map((d, index) => (
            <li
              key={d.full}
              tabIndex={0}
              aria-label={`${d.full}: ${count(d.value)}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="relative flex flex-1 flex-col items-center justify-end rounded-md pb-7 pt-3"
            >
              <span className="relative flex h-full w-full items-end justify-center">
                <motion.span
                  initial={{ height: 0 }}
                  animate={{ height: `${(d.value / top) * 100}%` }}
                  transition={{ duration: DURATION.slow, ease: EASE }}
                  className={`relative w-6 max-w-[60%] rounded-t-[4px] bg-chart transition-opacity ${active != null && active !== index ? 'opacity-50' : ''}`}
                >
                  {active === index ? (
                    <span className={`pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-md bg-steel px-2.5 py-1.5 text-xs text-white shadow-lg ${index === 0 ? 'left-0' : index === data.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>
                      <span className="block font-medium">{count(d.value)}</span>
                      {d.full}
                    </span>
                  ) : null}
                </motion.span>
              </span>
              <span className={`absolute bottom-0 whitespace-nowrap text-xs text-muted ${range === 'month' && index % 2 ? 'max-sm:hidden' : ''}`} aria-hidden="true">{d.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}

export default NewUsersChart
