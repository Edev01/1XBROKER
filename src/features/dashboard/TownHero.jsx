import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'
import { AnimatedNumber, IconButton, SkeletonBlock } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPrice, postedLabel } from '../../utils/propertyFormat'
import { SERIES, n } from './chartTheme'
import { dayLabel, isSale } from './feedStats'
import Town from './Town'
import TownStage from './TownStage'
import { createLayout } from './townLayout'
import { TYPE_NAMES, townView } from './townStats'

/** The slider's positions, and how long a full replay takes. */
const STEPS = 200
const REPLAY_MS = 8000

const momentLabel = (ms, hourly) => new Date(ms).toLocaleString('en-GB', {
  timeZone: 'Asia/Karachi',
  ...(hourly ? { hour: 'numeric', minute: '2-digit', hour12: true } : { weekday: 'short', day: 'numeric', month: 'short' }),
})

const AreaList = ({ districts, counts, areaCount, onOpen }) => (
  <div>
    <ul aria-label="Busiest areas" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:block lg:overflow-visible lg:px-0">
      {districts.map(({ key, name, city }, k) => (
        <li key={key} className="shrink-0 lg:border-b lg:border-[var(--town-rule)] lg:last:border-0">
          <button type="button" onClick={() => onOpen(key)} className="town-area flex min-h-11 w-full items-center gap-3 rounded-full border border-[var(--town-rule)] px-4 text-left text-sm lg:rounded-md lg:border-0 lg:px-2">
            <span className="min-w-0 flex-1 truncate"><span className="font-medium text-ink">{name}</span>{city ? <span className="ml-2 hidden text-muted lg:inline">{city}</span> : null}</span>
            <span className="tabular-nums text-ink">{n(counts[k])}<span className="sr-only"> {counts[k] === 1 ? 'listing' : 'listings'}</span></span>
            <ChevronRight className="hidden size-4 text-muted lg:block" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
    {areaCount > districts.length ? <p className="mt-2 hidden text-sm text-muted lg:block lg:px-2">The {districts.length} busiest of {n(areaCount)} areas</p> : null}
  </div>
)

const AreaDetails = ({ area, count, items, item, onSelect }) => {
  const index = items.indexOf(item)
  const facts = [
    ['For sale', n(area.sale)],
    ['For rent', n(area.rent)],
    area.medianPrice ? ['Typical sale price', formatPriceRangeLabel(area.medianPrice)] : null,
    area.medianRent ? ['Typical rent', formatPriceRangeLabel(area.medianRent)] : null,
  ].filter(Boolean)
  const purpose = item && (item.purpose === 'RENT' ? ' for rent' : isSale(item) ? ' for sale' : '')
  return (
    <section aria-label={area.name} className="rounded-2xl border border-line bg-surface p-4 shadow-lg">
      <h2 className="text-xl font-semibold tracking-tight text-ink">{area.name}</h2>
      <p className="text-sm text-muted">{area.city ? `${area.city}, ` : ''}{n(count)} new listing{count === 1 ? '' : 's'}{area.rows.length > area.items.length ? `, newest ${area.items.length} shown` : ''}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold text-ink">{value}</dd></div>)}
      </dl>
      <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          {item ? (
            <>
              <p className="flex items-center gap-2 text-sm text-ink"><span className="size-2.5 shrink-0 rounded-full" style={{ background: SERIES[item.slot] }} aria-hidden="true" />{item.slot === 4 ? 'Property' : item.slot === 3 ? 'Commercial property' : TYPE_NAMES[item.slot]}{purpose}</p>
              <p className="truncate text-lg font-semibold text-ink">{formatPrice(item.price, item.purpose === 'RENT' ? 'Rent' : 'Buy')}</p>
              <p className="text-sm text-muted">{postedLabel(new Date(item.time).toISOString())}</p>
            </>
          ) : <p className="text-sm text-muted">Nothing posted here yet at this point.</p>}
        </div>
        <IconButton icon={ChevronLeft} label="Older listing" disabled={index <= 0} onClick={() => onSelect(items[index - 1].id)} />
        <IconButton icon={ChevronRight} label="Newer listing" disabled={index < 0 || index === items.length - 1} onClick={() => onSelect(items[index + 1].id)} />
      </div>
      <Link to="/search" state={{ filters: { location: area.name, ...(area.city ? { city: area.city } : {}) } }} className="mt-3 flex h-10 items-center justify-center rounded-md bg-primary text-sm font-medium text-white transition hover:bg-primary-hover active:scale-[0.98]">Search this area</Link>
    </section>
  )
}

/**
 * Dashboard banner: the agent's busiest areas as a small town. Every building is one listing.
 * Give it the period as `key`, so a new period starts with the whole town in view.
 * `total` is null until it is known. `complete` and `loading` say whether more listings are on their way.
 */
const TownHero = ({ user, rows, complete, period, now, total, suffix = '', delta, loading, bar }) => {
  const [arrange] = useState(createLayout)
  const view = useMemo(() => townView(rows, complete, period.days, now), [rows, complete, period.days, now])
  // The town is built once, when all of it is known. Building it page by page would tear it down again each time.
  const [built, setBuilt] = useState(false)
  if (!built && rows.length && (view.ready || !loading)) setBuilt(true)
  const districts = useMemo(() => (built ? arrange(view.districts) : []), [built, arrange, view])
  const { startMs, endMs, moved } = view
  const [step, setStep] = useState(STEPS)
  const [playing, setPlaying] = useState(false)
  const [openKey, setOpenKey] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [type, setType] = useState(null)

  // Follows the clock, so a slow computer skips ahead instead of playing slowly
  useEffect(() => {
    if (!playing) return undefined
    let frame
    let began
    let from
    const tick = (time) => {
      if (began == null) began = time
      setStep((current) => {
        if (from == null) from = current
        return Math.min(STEPS, Math.max(current, Math.floor(from + ((time - began) / REPLAY_MS) * STEPS)))
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  if (playing && step >= STEPS) setPlaying(false)

  const whole = step >= STEPS
  const cutoff = whole ? Infinity : startMs + ((endMs - startMs) * step) / STEPS
  const counts = useMemo(() => districts.map((d) => (cutoff === Infinity ? d.rows.length : d.rows.filter((r) => r.time <= cutoff).length)), [districts, cutoff])
  const index = districts.findIndex((d) => d.key === openKey)
  const area = districts[index]
  const items = area ? area.items.filter((item) => item.time <= cutoff) : []
  const item = items.find(({ id }) => id === selectedId) || items[items.length - 1]
  const types = TYPE_NAMES.map((name, slot) => ({ name, slot })).filter(({ slot }) => districts.some((d) => d.items.some((i) => i.slot === slot)))

  const pick = useCallback((key, id = null) => {
    setOpenKey(key)
    setSelectedId(id)
  }, [])
  const close = useCallback(() => pick(null), [pick])

  const hourly = period.days === 1
  const until = dayLabel(view.end, { day: 'numeric', month: 'short', year: 'numeric' })
  const moment = momentLabel(Math.min(cutoff, endMs - 1), hourly)
  const past = whole ? null : view.times.filter((time) => time <= cutoff).length
  const shown = past ?? (moved ? (built ? view.times.length : null) : total)
  const span = moved ? (hourly ? `on ${until}` : `in the ${period.days} days to ${until}`) : period.text

  const headline = (
    <>
      {shown == null ? (loading ? <SkeletonBlock className="h-14 w-48" /> : null) : (
        <p>
          <span className="block text-6xl font-semibold leading-none tracking-tighter">{whole ? <AnimatedNumber value={shown} slow /> : <span className="tabular-nums">{n(shown)}</span>}{whole && !moved ? suffix : ''}</span>{' '}
          <span className="mt-2 block text-base">new {shown === 1 ? 'property' : 'properties'} {whole ? span : `by ${moment}`}</span>
        </p>
      )}
      {whole && !moved && delta ? <p className="mt-1 text-sm text-muted">{n(Math.abs(delta))} {delta > 0 ? 'more' : 'fewer'} than {period.before}</p> : null}
      {moved && built ? <p className="mt-1 text-sm text-muted">Nothing was posted {period.text}, so the town shows the last active {period.label.toLowerCase()}.</p> : null}
    </>
  )

  let side = <AreaList districts={districts} counts={counts} areaCount={view.areaCount} onOpen={pick} />
  if (area) side = <AreaDetails area={area} count={counts[index]} items={items} item={item} onSelect={setSelectedId} />
  else if (!districts.length) {
    side = loading ? <p role="status" className="text-sm text-muted">Building your town…</p>
      : <p className="text-sm text-muted">Your town is empty. It fills up as listings arrive from your <Link to="/messages" className="font-medium text-link underline underline-offset-2">WhatsApp groups</Link>.</p>
  }

  const controls = districts.length ? (
    <div className="town-side relative z-10 mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-line bg-surface p-2 pr-3 shadow-sm">
      <div className="flex min-w-0 flex-1 basis-80 items-center gap-3">
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Watch the town fill up'}
          title={playing ? 'Pause' : 'Watch the town fill up'}
          onClick={() => { if (!playing && whole) setStep(0); setPlaying(!playing) }}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-hover active:scale-95"
        >
          {playing ? <Pause className="size-5" fill="currentColor" aria-hidden="true" /> : <Play className="ml-0.5 size-5" fill="currentColor" aria-hidden="true" />}
        </button>
        <input
          type="range" min="0" max={STEPS} value={step} aria-label="Show the town as it was" aria-valuetext={whole && !moved ? 'Now' : moment}
          onChange={(event) => { setPlaying(false); setStep(Number(event.target.value)) }}
          className="town-range h-11 min-w-0 flex-1" style={{ '--done': `${(step / STEPS) * 100}%` }}
        />
        <span className="w-24 shrink-0 text-sm font-medium tabular-nums">{whole && !moved ? 'Now' : moment}</span>
      </div>
      <div role="group" aria-label="Highlight a type" className="flex flex-wrap gap-1">
        {types.map(({ name, slot }) => (
          <button key={name} type="button" aria-pressed={type === slot} onClick={() => setType(type === slot ? null : slot)} className={cn('town-area flex h-10 items-center gap-2 rounded-full px-2 text-sm sm:px-3', type === slot ? 'bg-sunken font-medium text-ink' : 'text-muted')}>
            <span className="size-3 rounded-sm" style={{ background: SERIES[slot] }} aria-hidden="true" />{name}
          </button>
        ))}
      </div>
    </div>
  ) : null

  return (
    <TownStage
      label="Your market as a town" user={user} headline={headline} side={side} controls={controls} bar={bar}
      town={<Town districts={districts} counts={counts} cutoff={cutoff} type={type} openKey={openKey} selectedId={item?.id} newestId={whole ? view.newestId : null} onPick={pick} />}
      caption={districts.length ? 'Each building is one listing. Within a type, taller means a higher price. The light marks the newest.' : null}
      open={area} backLabel="Back to all areas" onBack={close}
      onStep={districts.length > 1 ? (by) => pick(districts[(index + by + districts.length) % districts.length].key) : null}
    />
  )
}

export default TownHero
