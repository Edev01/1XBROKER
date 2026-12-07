import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarPlus, Flag, Flame, Heart, MessagesSquare, Search } from 'lucide-react'
import { AnimatedNumber, Button, Notice, SkeletonBlock, StatStrip } from '../../components/ui'
import { formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'
import LocationSuggestInput from '../../components/ui/LocationSuggestInput'
import CityNight from './CityNight'
import { Hero, HERO_BAR, HERO_BUTTON, HERO_FIELD, RotatingHint } from './Hero'
import LatestListings from './LatestListings'
import { Panel, QuickActions } from './Panel'
import PeriodSwitch from './PeriodSwitch'
import SavedSearches from './SavedSearches'
import { StatCard } from './StatCard'
import WhatsAppStatus from './WhatsAppStatus'
import { postedLabel } from '../../utils/propertyFormat'
import { coveredFrom, dayLabel, dayNumber, marketView, periodCount, topAreas } from './feedStats'
import { useDashboardData } from './useDashboardData'
import { usePeriod } from './usePeriod'

// Fetched together with the listings, so the graphs are ready when the figures are
const charts = import('./MarketCharts')
const ActivityPanel = lazy(() => charts.then((m) => ({ default: m.ActivityPanel })))
const MixPanels = lazy(() => charts.then((m) => ({ default: m.MixPanels })))
const PurposePanel = lazy(() => charts.then((m) => ({ default: m.PurposePanel })))

const ANY_PLACE = ['Search by area, society or phase']
const CHIPS = [
  { label: 'Houses', filters: { propertyType: 'House' } },
  { label: 'Plots', filters: { propertyType: 'Plot' } },
  { label: 'Flats', filters: { propertyType: 'Flat' } },
  { label: 'Commercial', filters: { propertyType: 'Commercial' } },
  { label: 'For rent', filters: { purpose: 'Rent' } },
]

/** `areas` are the busiest ones in the agent's own listings. They take turns as examples in the empty field. */
const HeroSearch = ({ areas }) => {
  const navigate = useNavigate()
  const [location, setLocation] = useState('')
  const [focused, setFocused] = useState(false)
  const run = (filters) => navigate('/search', { state: { filters: { location: location.trim(), ...filters } } })
  return (
    <div role="search">
      <div className={HERO_BAR}>
        <div className="relative min-w-0 flex-1" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
          <LocationSuggestInput
            value={location}
            onChange={setLocation}
            onSubmit={() => run()}
            onPick={(place) => run({ location: place })}
            label="Search by area, society or phase"
            placeholder=""
            inputClassName={HERO_FIELD}
          />
          {location ? null : <RotatingHint examples={areas?.length ? areas.map((a) => [a.name, a.city].filter(Boolean).join(', ')) : ANY_PLACE} paused={focused} />}
        </div>
        <button type="button" onClick={() => run()} className={HERO_BUTTON}>Search</button>
      </div>
      <ul aria-label="Quick searches" className="mt-4 flex flex-wrap justify-center gap-2">
        {CHIPS.map(({ label, filters }) => (
          <li key={label}>
            <button type="button" onClick={() => run(filters)} className="h-10 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition duration-150 hover:-translate-y-0.5 hover:border-accent-deep active:scale-[0.98]">{label}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

const TrendingAreas = ({ trending, days, finished, order }) => {
  const ready = trending && (trending.days === days || finished)
  const top = trending?.areas[0]?.count
  const covered = ready ? trending.days : days
  return (
    <Panel title="Trending areas" order={order} description={`Most new listings ${covered === 1 ? 'today' : `in the last ${covered} days`}`}>
      {finished && !trending?.areas.length ? <p className="text-sm text-muted">No listings with an area in this period.</p> : ready ? (
        <ol className="-mx-2">
          {trending.areas.map(({ name, city, count }) => (
            <li key={`${name}|${city}`}>
              <Link to="/search" state={{ filters: { location: name, ...(city ? { city } : {}) } }} className="block rounded-md px-2 py-2 transition-colors lg:py-4 hover:bg-sunken">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate"><span className="font-medium text-ink">{name}</span>{city ? <span className="ml-2 text-muted">{city}</span> : null}</span>
                  <span className="tabular-nums text-ink">{count.toLocaleString('en-US')}<span className="sr-only"> new listings</span></span>
                </span>
                <span className="mt-1.5 block h-1.5 rounded-full bg-sunken" aria-hidden="true">
                  <span className="grow-bar block h-full rounded-full bg-chart" style={{ width: `${(count / top) * 100}%` }} />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : <div role="status" aria-label="Loading trending areas" className="space-y-3">{[1, 2, 3, 4, 5].map((n) => <SkeletonBlock key={n} className="h-9" />)}</div>}
    </Panel>
  )
}

const ChartSkeleton = ({ className = 'h-96' }) => (
  <div role="status" aria-label="Loading graphs" className="h-full"><SkeletonBlock className={`!rounded-2xl ${className}`} /></div>
)

/** Only when every favourite has a saved date. Otherwise the count would be wrong. */
const favouriteCount = ({ total, items }, days) => {
  const rows = items.map((p) => ({ time: new Date(p.favouritedAt || NaN).getTime() }))
  if (!rows.length || rows.length < total || rows.some((r) => Number.isNaN(r.time))) return null
  return periodCount(rows, -Infinity, days)
}

const n = (value) => Number(value).toLocaleString('en-US')

const AgentDashboard = ({ user, favourites, savedSearches, onRemoveSearch, whatsapp, onNewSearch, onReload, setToast }) => {
  const data = useDashboardData(user?.id)
  const [period, setPeriod] = usePeriod()
  const { days } = period
  const { rows, complete, flagged, chats, checkedAt, retrying, needDays } = data
  const finished = !data.busy && !retrying
  // Everything is counted as of the last check, so a saved feed is never compared with a later hour
  const now = checkedAt || undefined
  const from = coveredFrom(rows, complete)

  useEffect(() => { needDays(days) }, [needDays, days])

  const posted = useMemo(() => periodCount(rows, from, days, now), [rows, from, days, now])
  const trending = useMemo(() => topAreas(rows, from, days, 5, now), [rows, from, days, now])
  const market = useMemo(() => marketView(rows, from, days, now), [rows, from, days, now])

  // A feed saved yesterday says nothing about today
  const current = Boolean(checkedAt) && (days > 1 || dayNumber(checkedAt) === dayNumber(Date.now()))
  // More listings than could be read: show what was counted, with a plus
  const capped = current && finished && !data.error && !posted.ready && rows.length > 0
  const count = current && (posted.ready || capped) ? posted.count : null

  const hottest = trending?.areas[0]
  const areaReady = current && trending && (trending.days === days || finished)
  const hottestSeries = useMemo(() => (
    hottest ? periodCount(rows.filter((r) => r.area.toLowerCase() === hottest.name.toLowerCase() && String(r.city).toLowerCase() === String(hottest.city).toLowerCase()), from, days, now).series : null
  ), [rows, hottest, from, days, now])
  const flaggedNow = flagged ? periodCount(flagged.rows, coveredFrom(flagged.rows, flagged.complete), days) : null
  const savedNow = favourites?.items ? favouriteCount(favourites, days) : null

  const retry = () => {
    data.retry()
    if (favourites?.failed) onReload()
  }

  const noRows = !rows.length && (data.busy || retrying)
  const until = dayLabel(market.end, { day: 'numeric', month: 'short', year: 'numeric' })
  let chartPeriod = period.text
  if (market.stale) chartPeriod = days === 1 ? `on ${until}` : `in the ${days} days to ${until}`
  else if (!market.ready) chartPeriod = data.busy ? 'so far, older days are loading' : `since ${dayLabel(market.start)}, the earliest full day loaded`
  const chartProps = { market, hourly: days === 1, period: chartPeriod, emptyText: days === 1 && rows.length ? 'Nothing posted yet today' : 'Fills in as listings arrive' }
  const drawn = (graph, className) => (noRows ? <ChartSkeleton className={className} /> : <Suspense fallback={<ChartSkeleton className={className} />}>{graph}</Suspense>)

  const chatFigure = (label, value, note) => (
    value == null && chats !== undefined ? { label, text: '–', note: 'Not available right now' } : { label, value, note, loading: chats === undefined }
  )
  const priceFigure = (label, value, none) => ({ label, text: value ? formatPriceRangeLabel(value) : '–', note: value ? 'Half are lower, half are higher' : none, loading: noRows })

  return (
    <div>
      <Hero user={user} tall art={<CityNight count={count || 0} period={period.id} />} bar={<HeroSearch areas={trending?.areas} />}>
        <div className="mt-5 min-h-32" aria-live="polite">
          {count == null ? (rows.length && data.busy ? <p className="text-lg">Counting the listings posted {period.text}…</p> : null) : (
            <>
              <p className="flex flex-wrap items-end gap-x-4 gap-y-1">
                <span className="hero-number text-7xl font-semibold tracking-tighter sm:text-8xl"><AnimatedNumber value={count} slow />{capped ? '+' : ''}</span>{' '}
                <span className="max-w-40 pb-1.5 text-lg leading-6">new {count === 1 ? 'property' : 'properties'} {period.text}</span>
              </p>
              {posted.delta ? <p className="mt-3 text-sm text-brand-200">{n(Math.abs(posted.delta))} {posted.delta > 0 ? 'more' : 'fewer'} than {period.before}</p> : null}
            </>
          )}
        </div>
      </Hero>

      <div className="content-enter mx-auto w-full max-w-[1600px] space-y-4 px-4 pb-6 pt-8 sm:space-y-6 sm:px-6 lg:px-8 lg:pb-8">
        <div className="pointer-events-none sticky top-3 z-20 flex justify-center"><PeriodSwitch period={period} onChange={setPeriod} /></div>
        <p className="text-center text-sm text-muted">
          {market.stale ? `Nothing new has arrived since ${until}, so the graphs show the days before that. ` : `Figures and graphs from your WhatsApp groups, ${period.text}. `}
          {data.busy && checkedAt ? 'Updating…' : checkedAt ? `Updated ${postedLabel(new Date(checkedAt).toISOString()).toLowerCase()}.` : ''}
        </p>

        {data.error ? (
          <Notice
            tone={retrying ? 'warning' : 'danger'}
            title={data.latest ? 'Showing your last saved listings' : retrying ? 'Still waiting for your listings' : 'Your listings could not be loaded'}
            action={<Button size="sm" loading={data.busy} onClick={retry}>Try again</Button>}
          >
            {data.error}{retrying ? ' Datalou keeps trying by itself.' : ''}
          </Notice>
        ) : null}

        <section aria-label="Overview" className="grid gap-4 sm:gap-6 lg:grid-cols-12">
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:order-2 lg:col-span-5">
            <StatCard
              order={1} to="/search" state={{ filters: {} }} icon={CalendarPlus} label="New listings"
              loading={count == null && !finished} unavailable={count == null} value={count} suffix={capped ? '+' : ''}
              trend={posted.delta != null ? { delta: posted.delta, against: period.before } : null}
              note={days > 1 && count ? `About ${n(Math.round(count / days))} a day` : `Posted ${period.text}`} spark={posted.series}
            />
            <StatCard
              order={2} to="/search" state={{ filters: hottest ? { location: hottest.name, ...(hottest.city ? { city: hottest.city } : {}) } : {} }} icon={Flame} label="Hottest area"
              loading={!areaReady && !finished} unavailable={!areaReady} text={hottest ? hottest.name : 'None yet'}
              note={hottest ? `${hottest.city ? `${hottest.city}, ` : ''}${n(hottest.count)} new listing${hottest.count === 1 ? '' : 's'}` : `No areas named ${period.text}`} spark={hottestSeries}
            />
            <StatCard
              order={3} to="/favourites" icon={Heart} label="My favourites" loading={!favourites} unavailable={favourites?.failed} value={favourites?.total}
              note={savedNow ? `${n(savedNow.count)} saved ${period.text}` : 'Listings you saved'} spark={savedNow?.series}
            />
            <StatCard
              order={4} to="/flagged" icon={Flag} label="Flagged prices" loading={flagged === undefined} unavailable={flagged === null}
              value={flaggedNow?.ready ? flaggedNow.count : flagged?.total}
              note={flaggedNow?.ready ? `Posted ${period.text}, ${n(flagged.total)} in total` : 'In total. Prices that look wrong'} spark={flaggedNow?.ready ? flaggedNow.series : null}
            />
          </div>
          <div className="min-w-0 lg:col-span-7">{drawn(<ActivityPanel {...chartProps} />, 'h-full min-h-96')}</div>
        </section>

        <div className="reveal">{drawn(<MixPanels {...chartProps} />)}</div>

        <div className="reveal grid gap-4 sm:gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7"><LatestListings latest={data.latest} error={retrying ? '' : data.error} onRetry={retry} setToast={setToast} order={5} /></div>
          <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-5">
            <TrendingAreas trending={trending} days={days} finished={finished} order={6} />
            <StatStrip
              className="!grid grid-cols-2"
              items={[
                priceFigure('Typical sale price', market.medianPrice, 'No sale prices in this period'),
                priceFigure('Typical rent', market.medianRent, 'No rents in this period'),
                chatFigure('Chats monitored', chats?.monitored, chats?.total != null ? `Of ${n(chats.total)} found` : 'In your WhatsApp'),
                chatFigure('Messages saved', chats?.messages, 'From your WhatsApp'),
              ]}
            />
          </div>
        </div>

        <div className="reveal">{drawn(<PurposePanel {...chartProps} />)}</div>

        <div className="reveal grid gap-4 sm:gap-6 lg:grid-cols-3">
          <QuickActions
            order={7}
            actions={[
              { to: '/search', label: 'New search', icon: Search, onClick: onNewSearch },
              { to: '/favourites', label: 'My favourites', icon: Heart },
              { to: '/flagged', label: 'Flagged prices', icon: Flag },
              { to: '/messages', label: 'Messages', icon: MessagesSquare },
            ]}
          />
          <SavedSearches searches={savedSearches} onRemove={onRemoveSearch} order={8} />
          <WhatsAppStatus {...whatsapp} syncedAt={checkedAt} newestListing={rows[0]?.time} order={9} />
        </div>
      </div>
    </div>
  )
}

export default AgentDashboard
