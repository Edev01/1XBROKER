import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { DURATION, EASE } from '../../lib/motion'
import { PERIODS } from './usePeriod'

/** Stays in reach while scrolling, because it changes everything below it. */
const PeriodSwitch = ({ period, onChange }) => (
  <div role="group" aria-label="Show figures for" className="pointer-events-auto flex gap-1 rounded-full border border-line bg-surface p-1.5 shadow-lg">
    {PERIODS.map((p) => {
      const active = p.id === period.id
      return (
        <button
          key={p.id}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(p)}
          className={cn('relative h-10 rounded-full px-6 text-sm font-medium transition-colors duration-150', active ? 'bg-primary text-white' : 'text-muted hover:text-ink')}
        >
          {active ? <motion.span layoutId="dashboard-period" transition={{ duration: DURATION.base, ease: EASE }} className="absolute inset-0 rounded-full bg-primary" aria-hidden="true" /> : null}
          <span className="relative">{p.label}</span>
        </button>
      )
    })}
  </div>
)

export default PeriodSwitch
