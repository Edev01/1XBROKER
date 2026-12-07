import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'
import { AnimatedNumber, IconButton, SkeletonBlock } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPrice, postedLabel } from '../../utils/propertyFormat'
import { SERIES, n } from './chartTheme'
import { dayLabel, isSale } from './feedStats'
import { greetingFor, longDate } from './greeting'
import Town from './Town'
import { TYPE_NAMES, townView } from './townStats'

const STEPS = { day: 24, week: 28, month: 30 }
const TICK_MS = 230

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

const AreaDetails = ({ area, count, items, item, onSelect, onClose }) => {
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
      {/* Focus moves here with the camera, so the keyboard carries on from the same place */}
      <button type="button" autoFocus onClick={onClose} className="-ml-1 flex h-9 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />All areas
      </button>
      <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">{area.name}</h2>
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
 * `total` is null until it is known.
 */
const TownHero = ({ user, rows, period, now, total, suffix = '', delta, loading, bar }) => {
  const view = useMemo(() => townView(rows, period.days, now), [rows, period.days, now])
  const { districts, startMs, endMs, moved } = view
  const steps = STEPS[period.id]
  const [step, setStep] = useState(steps)
  const [playing, setPlaying] = useState(false)
  const [openKey, setOpenKey] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [type, setType] = useState(null)

  useEffect(() => {
    if (!playing) return undefined
    if (step >= steps) {
      setPlaying(false)
      return undefined
    }
    const timer = setTimeout(() => setStep(step + 1), TICK_MS)
    return () => clearTimeout(timer)
  }, [playing, step, steps])

  const whole = step >= steps
  const cutoff = whole ? Infinity : startMs + ((endMs - startMs) * step) / steps
  const counts = districts.map((d) => (whole ? d.rows.length : d.rows.filter((r) => r.time <= cutoff).length))
  const area = districts.find((d) => d.key === openKey)
  const items = area ? area.items.filter((item) => item.time <= cutoff) : []
  const item = items.find(({ id }) => id === selectedId) || items[items.length - 1]
  const types = TYPE_NAMES.map((name, slot) => ({ name, slot })).filter(({ slot }) => districts.some((d) => d.items.some((i) => i.slot === slot)))

  const pick = useMemo(() => (key, id = null) => {
    setOpenKey(key)
    setSelectedId(id)
  }, [])
  const close = () => pick(null)

  // On the window, because clicking a building leaves nothing focused
  useEffect(() => {
    if (!openKey) return undefined
    const onKey = (event) => { if (event.key === 'Escape') pick(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openKey, pick])

  const hourly = period.days === 1
  const until = dayLabel(view.end, { day: 'numeric', month: 'short', year: 'numeric' })
  const moment = momentLabel(Math.min(cutoff, endMs - 1), hourly)
  const past = whole ? null : view.times.filter((time) => time <= cutoff).length
  const shown = past ?? (moved ? view.times.length : total)
  const span = moved ? (hourly ? `on ${until}` : `in the ${period.days} days to ${until}`) : period.text

  return (
    <>
      <section aria-label="Your market as a town" className="town-stage relative overflow-hidden text-ink">
        {/* Keeps the figures readable when the camera moves in */}
        {area ? <div className="town-scrim" aria-hidden="true" /> : null}
        <div className="mx-auto max-w-[1600px] px-5 pb-14 pt-7 sm:px-8 lg:px-12">
          <div className="grid gap-x-8 lg:min-h-[37rem] lg:grid-cols-[21rem_minmax(0,1fr)]">
            {/* On small screens the town comes between the figures and the details of an area */}
            <div className="contents lg:relative lg:z-10 lg:block lg:min-w-0">
              <div className="relative z-10 min-w-0">
                <p className="text-sm text-muted">{longDate()}</p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greetingFor(user)}</h1>
                <div className="mt-4 min-h-24">
                  {shown == null ? (loading ? <SkeletonBlock className="h-14 w-48" /> : null) : (
                    <p>
                      <span className="block text-6xl font-semibold leading-none tracking-tighter">{whole ? <AnimatedNumber value={shown} slow /> : <span className="tabular-nums">{n(shown)}</span>}{whole && !moved ? suffix : ''}</span>{' '}
                      <span className="mt-2 block text-base">new {shown === 1 ? 'property' : 'properties'} {whole ? span : `by ${moment}`}</span>
                    </p>
                  )}
                  {whole && !moved && delta ? <p className="mt-1 text-sm text-muted">{n(Math.abs(delta))} {delta > 0 ? 'more' : 'fewer'} than {period.before}</p> : null}
                  {moved ? <p className="mt-1 text-sm text-muted">Nothing was posted {period.text}, so the town shows the last active {period.label.toLowerCase()}.</p> : null}
                </div>
              </div>
              <div className={cn('relative z-10 mt-4 min-w-0', area && 'order-last')}>
                {area ? <AreaDetails key={area.key} area={area} count={counts[districts.indexOf(area)]} items={items} item={item} onSelect={setSelectedId} onClose={close} />
                  : districts.length ? <AreaList districts={districts} counts={counts} areaCount={view.areaCount} onOpen={pick} />
                    : loading ? <p className="text-sm text-muted">Building your town…</p>
                      : <p className="text-sm text-muted">Your town is empty. It fills up as listings arrive from your <Link to="/messages" className="font-medium text-link underline underline-offset-2">WhatsApp groups</Link>.</p>}
              </div>
            </div>
            <div className="relative mt-6 min-w-0 self-center lg:mt-0">
              <Town districts={districts} counts={counts} cutoff={cutoff} type={type} openKey={area?.key} selectedId={item?.id} onPick={pick} />
              {districts.length && !area ? <p className="mt-3 text-sm text-muted lg:absolute lg:-bottom-6 lg:left-0 lg:mt-0 lg:w-60">Each building is one listing. Within a type, taller means a higher price.</p> : null}
            </div>
          </div>

          {districts.length ? (
            <div className="relative z-10 mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-line bg-surface p-2 pr-3 shadow-sm">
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
                  type="range" min="0" max={steps} value={step} aria-label="Show the town as it was" aria-valuetext={whole && !moved ? 'Now' : moment}
                  onChange={(event) => { setPlaying(false); setStep(Number(event.target.value)) }}
                  className="town-range h-11 min-w-0 flex-1" style={{ '--done': `${(step / steps) * 100}%` }}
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
          ) : null}
        </div>
      </section>
      <div className="content-enter relative z-30 -mt-9 px-4 sm:px-6">{bar}</div>
    </>
  )
}

export default TownHero
