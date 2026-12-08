import { lazy, Suspense, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import AgentDashboard from '../dashboard/AgentDashboard'

const BlockDashboard = lazy(() => import('./BlockDashboard'))
const KEY = 'datalou_dashboard'
const SWITCH = 'pointer-events-auto h-10 shrink-0 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink shadow-sm transition hover:border-accent-deep active:scale-[0.98]'

const readChoice = () => {
  try { return localStorage.getItem(KEY) } catch { return null }
}

/** Blocks, unless the person chose the classic dashboard, asked for less motion, or the browser can't draw them. */
const DashboardHome = ({ theme, ...props }) => {
  const reduceMotion = useReducedMotion()
  const [choice, setChoice] = useState(readChoice)
  const [failed, setFailed] = useState(false)
  const choose = (next) => {
    setChoice(next)
    try { localStorage.setItem(KEY, next) } catch { /* the choice lasts for this visit */ }
  }
  if (reduceMotion || failed || choice === 'classic') {
    return <AgentDashboard {...props} viewSwitch={reduceMotion || failed ? null : <button type="button" className={SWITCH} onClick={() => choose('blocks')}>Block view</button>} />
  }
  return (
    <Suspense fallback={<p role="status" className="p-8 text-center text-muted">Opening your dashboard…</p>}>
      <BlockDashboard {...props} theme={theme} onFail={() => setFailed(true)} viewSwitch={<button type="button" className={SWITCH} onClick={() => choose('classic')}>Classic view</button>} />
    </Suspense>
  )
}

export default DashboardHome
