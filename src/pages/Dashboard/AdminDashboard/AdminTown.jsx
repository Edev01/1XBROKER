import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { AnimatedNumber, SkeletonBlock } from '../../../components/ui'
import { SERIES, n } from '../../../features/dashboard/chartTheme'
import Town from '../../../features/dashboard/Town'
import TownStage from '../../../features/dashboard/TownStage'
import { LOTS, createLayout } from '../../../features/dashboard/townLayout'

const agentUrl = (id) => `/admin/users/${encodeURIComponent(id)}`
const agentsText = (count) => `${n(count)} agent${count === 1 ? '' : 's'}`

/** Agents grouped by `plan`, the ones with the most messages first. Taller means more messages saved. */
const neighbourhoods = (plans) => {
  const most = Math.max(1, ...plans.flatMap((plan) => plan.agents.map((a) => a.messageCount)))
  return plans.map(({ name, slot, agents }) => ({
    key: name,
    name,
    slot,
    count: agents.length,
    items: [...agents].sort((a, b) => b.messageCount - a.messageCount).slice(0, LOTS)
      .map((a) => ({ id: a.id, name: a.fullName, messages: a.messageCount, slot, kind: a.messageCount > most / 2 ? 2 : 0, tall: a.messageCount / most, time: 0 })),
  }))
}

/** Admin banner: a town where every house is an agent and every neighbourhood a billing status. */
const AdminTown = ({ user, plans, hits, period, followUp, loading, bar }) => {
  const navigate = useNavigate()
  const [arrange] = useState(createLayout)
  const [openKey, setOpenKey] = useState(null)
  const districts = useMemo(() => (loading ? [] : arrange(neighbourhoods(plans))), [arrange, plans, loading])
  const counts = useMemo(() => districts.map((d) => d.count), [districts])
  const index = districts.findIndex((d) => d.key === openKey)
  const open = districts[index]
  const close = useCallback(() => setOpenKey(null), [])
  // The first click moves in, the next one opens the agent
  const pick = useCallback((key, id) => {
    if (key === openKey && id != null) navigate(agentUrl(id))
    else setOpenKey(key)
  }, [openKey, navigate])

  const row = 'town-area flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-sm'
  let side = <p className="text-sm text-muted">The town is empty. <Link to="/admin/users/new" className="font-medium text-link underline underline-offset-2">Create the first agent</Link></p>
  if (loading) side = <p role="status" className="text-sm text-muted">Loading your agents…</p>
  else if (open) {
    side = (
      <section aria-label={open.name} className="rounded-2xl border border-line bg-surface p-4 shadow-lg">
        <h2 className="text-xl font-semibold tracking-tight">{open.name}</h2>
        <p className="text-sm text-muted">{agentsText(open.count)}{open.count > open.items.length ? `, the ${open.items.length} most active shown` : ''}</p>
        <ul className="-mx-2 mt-3 max-h-64 overflow-y-auto">
          {open.items.map(({ id, name, messages }) => (
            <li key={id}>
              <Link to={agentUrl(id)} className="flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-sunken">
                <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                <span className="tabular-nums text-muted">{n(messages)} message{messages === 1 ? '' : 's'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    )
  } else if (districts.length) {
    side = (
      <ul aria-label="Agents by billing status">
        {districts.map(({ key, name, slot, count }) => (
          <li key={key} className="border-b border-[var(--town-rule)] last:border-0">
            <button type="button" onClick={() => setOpenKey(key)} className={row}>
              <span className="size-3 rounded-sm" style={{ background: SERIES[slot] }} aria-hidden="true" />
              <span className="flex-1 font-medium">{name}</span>
              <span className="tabular-nums">{n(count)}<span className="sr-only"> agents</span></span>
              <ChevronRight className="size-4 text-muted" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <TownStage
      label="Welcome" user={user} bar={bar} side={side}
      headline={(
        <>
          {hits === undefined ? <SkeletonBlock className="h-14 w-48" /> : hits == null ? null : (
            <p>
              <span className="block text-6xl font-semibold leading-none tracking-tighter"><AnimatedNumber value={hits} slow /></span>{' '}
              <span className="mt-2 block text-base">AI request{hits === 1 ? '' : 's'} {period.text}</span>
            </p>
          )}
          {loading ? null : <p className="mt-1 text-sm text-muted">{followUp}</p>}
        </>
      )}
      town={<Town districts={districts} counts={counts} openKey={openKey} onPick={pick} />}
      caption={districts.length ? 'Each building is one agent. Taller means more messages saved.' : null}
      open={open} backLabel="Back to all agents" onBack={close}
      onStep={districts.length > 1 ? (by) => setOpenKey(districts[(index + by + districts.length) % districts.length].key) : null}
    />
  )
}

export default AdminTown
