import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import '@fontsource-variable/archivo/wdth.css'
import './blocks.css'
import { PROPERTY_STATUS_SELECTABLE } from '../../api'
import { formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import { Button, Notice } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPrice, postedLabel } from '../../utils/propertyFormat'
import HeroSearch from '../dashboard/HeroSearch'
import PeriodSwitch from '../dashboard/PeriodSwitch'
import SavedSearches from '../dashboard/SavedSearches'
import WhatsAppStatus from '../dashboard/WhatsAppStatus'
import { SERIES, n } from '../dashboard/chartTheme'
import { coveredFrom, dayLabel, isSale, periodCount } from '../dashboard/feedStats'
import { greetingFor } from '../dashboard/greeting'
import { useDashboardData } from '../dashboard/useDashboardData'
import { usePeriod } from '../dashboard/usePeriod'
import { usePropertyDetails } from '../dashboard/usePropertyDetails'
import { TYPES, blockView, hourLabel, isPricedSale } from './blockView'
import { DISPLAY_FONT, buildFormations } from './formations'
import { Budget, Chapter, FactList, Figure, NewestCard, Timeline } from './parts'
import { NIGHT, PRICES, createStage } from './stage'

const AREAS = 1
const TYPE = 4

const percent = (part, whole) => {
  const share = (part / whole) * 100
  return share < 1 ? 'under 1%' : `${Math.round(share)}%`
}
const ago = (time) => postedLabel(new Date(time).toISOString())
const areaFilters = ({ name, city }) => ({ location: name, ...(city ? { city } : {}) })
const known = (value) => (value == null ? '–' : n(value))
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))

/** The big number is drawn with this typeface, so it has to be there first. */
const useDisplayFont = () => {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    const done = () => { if (live) setReady(true) }
    const limit = setTimeout(done, 2500)
    document.fonts.load(`800 40px ${DISPLAY_FONT}`, '0123456789,+').then(done, done)
    return () => { live = false; clearTimeout(limit) }
  }, [])
  return ready
}

/** What the block under the pointer, or the followed one, is. */
const Tag = ({ ref, row, hint, onClose }) => {
  const type = TYPES[row.slot].one
  const purpose = row.purpose === 'RENT' ? ' for rent' : isSale(row) ? ' for sale' : ''
  return (
    <div ref={ref} className="blocks-tag">
      <span className="min-w-0">
        <span className="block font-semibold">{type === 'Other' ? 'Property' : type}{purpose}, {formatPrice(row.price, row.purpose === 'RENT' ? 'Rent' : 'Buy').replace(/^Price/, 'price')}</span>
        <span className="block text-muted">{[row.area, row.city].filter(Boolean).join(', ') || 'Area not named'}, {ago(row.time).replace(/^Just/, 'just')}</span>
        {hint ? <span className="block text-muted">Click to follow it while you scroll</span> : null}
      </span>
      {onClose ? <button type="button" aria-label="Stop following this listing" onClick={onClose} className="blocks-tag-close"><X className="size-4" aria-hidden="true" /></button> : null}
    </div>
  )
}

/**
 * The dashboard as one set of blocks, one per listing, that regroups as the page is scrolled.
 * `onFail` is called when the browser can't draw it.
 */
const BlockDashboard = ({ user, favourites, savedSearches, onRemoveSearch, whatsapp, onReload, setToast, theme, viewSwitch, onFail }) => {
  const data = useDashboardData(user?.id)
  const [period, setPeriod] = usePeriod()
  const { days } = period
  const { rows, complete, flagged, chats, checkedAt, retrying, needDays } = data
  const finished = !data.busy && !retrying
  const now = checkedAt || undefined
  const fontReady = useDisplayFont()
  const details = usePropertyDetails(data.latest, setToast)

  useEffect(() => { needDays(days) }, [needDays, days])

  const current = useMemo(() => blockView(rows, complete, days, now), [rows, complete, days, now])
  const { delta } = useMemo(() => periodCount(rows, coveredFrom(rows, complete), days, now), [rows, complete, days, now])
  // Built once the whole period is known, then again only when a listing was added or removed
  const suffix = !current.ready && finished ? '+' : ''
  const signature = useMemo(() => `${days}|${suffix}|${current.blocks.map((b) => b.id).join()}`, [days, suffix, current])
  const [shown, setShown] = useState(null)
  if ((current.ready || finished) && current.blocks.length && shown?.signature !== signature) setShown({ signature, suffix, view: current, period })
  const view = shown?.view
  const formations = useMemo(() => (fontReady && shown ? buildFormations(shown.view, shown.suffix, formatPriceRangeLabel) : null), [fontReady, shown])

  const root = useRef(null)
  const holder = useRef(null)
  const labels = useRef(null)
  const tag = useRef(null)
  const tagPlace = useRef(null)
  const stage = useRef(null)
  const slots = useRef([])
  const layout = useRef({ tops: [], height: 1, end: 0 })
  const [active, setActive] = useState(0)
  const [hover, setHover] = useState(null)
  const [marked, setMarked] = useState(null)
  const [typed, setTyped] = useState('')
  const failed = useRef(onFail)
  useEffect(() => { failed.current = onFail })

  const placeTag = useCallback(() => {
    const place = tagPlace.current
    if (!tag.current || !place) return
    const half = tag.current.offsetWidth / 2 + 8
    const x = clamp(place.x, half, Math.max(half, holder.current.clientWidth - half))
    const y = clamp(place.y - 10, tag.current.offsetHeight + 12, holder.current.clientHeight - 96)
    tag.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }, [])

  useEffect(() => {
    try {
      const made = createStage({
        holder: holder.current,
        measure: () => {
          const { height, tops, end } = layout.current
          const top = root.current.closest('main').scrollTop
          return { at: layout.current.at || 0, local: Array.from({ length: NIGHT + 1 }, (_, i) => (top - (tops[i] ?? 0)) / (height * 0.6)), visible: top < end }
        },
        onFrame: ({ tag: place }) => { tagPlace.current = place; placeTag() },
        onHover: setHover,
        onPick: (row) => setMarked((before) => (row && before?.id !== row.id ? row : null)),
        onFail: () => failed.current(),
      })
      stage.current = made
      return () => { made.dispose(); stage.current = null }
    } catch {
      failed.current()
      return undefined
    }
  }, [placeTag])

  const hasChapters = Boolean(view)
  useLayoutEffect(() => {
    const scroller = root.current.closest('main')
    const chapters = [...root.current.querySelectorAll('[data-chapter]')]
    const onScroll = () => {
      const { height, tops } = layout.current
      // A chapter is in place once its top reaches the top of the screen. The blocks travel until then.
      const at = tops.slice(1).reduce((sum, top) => sum + clamp((scroller.scrollTop - top + height) / height, 0, 1), 0)
      layout.current.at = at
      chapters.forEach((chapter, i) => { chapter.firstElementChild.style.opacity = clamp(1 - (Math.abs(at - i) - 0.15) / 0.3, 0, 1) })
      setActive(Math.round(at))
    }
    const read = () => {
      const height = scroller.clientHeight
      root.current.style.setProperty('--screen', `${height}px`)
      const start = root.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      layout.current = { height, tops: chapters.map((chapter) => chapter.offsetTop + start), end: root.current.offsetHeight + start }
      onScroll()
      stage.current?.wake()
    }
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(scroller)
    watcher.observe(root.current)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      watcher.disconnect()
    }
  }, [hasChapters])

  useEffect(() => { stage.current?.setTheme(theme) }, [theme])
  useEffect(() => {
    if (!formations) return
    stage.current?.setBlocks(view.blocks, formations)
    const places = formations.flatMap((f, chapter) => f.labels.map((label) => ({ chapter, at: label.at, small: label.small })))
    stage.current?.setLabels(places.map((place, i) => ({ ...place, el: labels.current.children[i] })))
  }, [formations, view])
  useEffect(() => { stage.current?.mark(marked?.id) }, [marked, formations])
  useLayoutEffect(placeTag, [hover, marked, placeTag])
  const newest = details.items.map((p) => p.id).join()
  useEffect(() => {
    stage.current?.setHeroes((data.latest || []).map((p, i) => ({ id: p.id, slot: slots.current[i] })))
  }, [newest, formations, data.latest])

  const pointAt = useCallback((chapter, test) => stage.current?.setFilter(chapter, test), [])
  const setBudget = useCallback((test) => pointAt(PRICES, test), [pointAt])

  // Typing in the search field already sorts the blocks
  const typedTest = useMemo(() => {
    const words = typed.toLowerCase().split(/[\s,]+/).filter(Boolean)
    if (words.join('').length < 2) return null
    return (row) => words.every((word) => `${row.area} ${row.city}`.toLowerCase().includes(word))
  }, [typed])
  useEffect(() => { pointAt(0, typedTest) }, [typedTest, pointAt])
  const matches = typedTest && view ? view.blocks.filter(typedTest).length : null

  const go = (chapter) => {
    const { tops, height } = layout.current
    root.current.closest('main').scrollTo({ top: tops[chapter] + (chapter ? height * 0.3 : 0), behavior: 'smooth' })
  }
  const retry = () => {
    data.retry()
    if (favourites?.failed) onReload()
  }

  const total = view?.blocks.length
  const busiest = view?.areas[0]
  const lead = view?.types[0]
  const sales = useMemo(() => view?.blocks.filter(isPricedSale) || [], [view])
  const over = shown?.period || period
  const until = view ? dayLabel(view.end, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  const span = view?.moved ? (over.days === 1 ? `on ${until}` : `in the ${over.days} days to ${until}`) : over.text
  const tagged = hover || marked

  let intro
  if (view) {
    let text = `${greetingFor(user)}. Every block is one listing from your WhatsApp groups.`
    if (matches != null) text = matches ? `${n(matches)} of them ${matches === 1 ? 'matches' : 'match'} “${typed.trim()}”.` : `None of them match “${typed.trim()}”. Search also looks through older listings.`
    else if (delta && !view.moved && period.id === over.id) text += ` ${n(Math.abs(delta))} ${delta > 0 ? 'more' : 'fewer'} than ${over.before}.`
    intro = (
      <>
        <h1 className="blocks-display text-2xl sm:text-4xl">
          <span className={formations?.[0].spelled ? 'sr-only' : undefined}>{n(total)}{shown.suffix} </span>
          new {total === 1 ? 'property' : 'properties'} {span}
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-base" aria-live="polite">{text}</p>
      </>
    )
  } else if (!finished || rows.length) {
    intro = <h1 role="status" className="blocks-display text-2xl sm:text-4xl">Collecting your listings…</h1>
  } else if (!data.error) {
    intro = (
      <>
        <h1 className="blocks-display text-2xl sm:text-4xl">No listings yet</h1>
        <p className="mt-2 text-base">Choose which <Link to="/messages" className="font-semibold underline underline-offset-4">WhatsApp groups</Link> to monitor. Every listing they post becomes a block here.</p>
      </>
    )
  }

  return (
    <div>
      <div ref={root} className={cn('blocks relative', !view && 'blocks-waiting')}>
        <div className="blocks-track z-0"><div className="blocks-screen">
          <div ref={holder} className="blocks-canvas" />
          {/* The chapters say the same in words, so the keyboard and screen readers skip these */}
          <div ref={labels} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {formations?.flatMap((f, chapter) => f.labels.map(({ key, title, text, small, filters }) => {
              const content = <><span className="block max-w-40 truncate">{title}</span>{text ? <span className="block font-normal">{text}</span> : null}</>
              return filters
                ? <Link key={`${chapter}-${key}`} tabIndex={-1} to="/search" state={{ filters }} className="blocks-label pointer-events-auto">{content}</Link>
                : <span key={`${chapter}-${key}`} className={cn('blocks-label', small && 'blocks-label-small')}>{content}</span>
            }))}
          </div>
        </div></div>

        <div className="blocks-track blocks-chrome z-20"><div className="blocks-screen">
          {tagged ? <Tag ref={tag} row={tagged} hint={hover && marked?.id !== hover.id} onClose={hover ? null : () => setMarked(null)} /> : null}
          <div className="blocks-top"><PeriodSwitch period={period} onChange={setPeriod} />{viewSwitch}</div>
          {view ? (
            <Timeline
              active={active} onGo={go}
              items={[
                { label: 'New listings', value: `${n(total)}${shown.suffix}` },
                { label: 'Busiest area', value: busiest?.name || '–' },
                { label: 'Busiest hour', value: hourLabel(view.peakHour) },
                { label: 'Typical price', value: view.medianPrice ? formatPriceRangeLabel(view.medianPrice) : '–' },
                { label: 'Most common', value: lead.many },
                { label: 'Newest', value: ago(view.blocks[0].time) },
              ]}
            />
          ) : null}
        </div></div>

        <Chapter index={0} title="New listings" className="blocks-text-first">
          {data.error ? (
            <div className="mx-auto mb-4 w-full max-w-2xl text-left">
              <Notice
                tone={retrying ? 'warning' : 'danger'}
                title={view ? 'Showing your last saved listings' : 'Your listings could not be loaded'}
                action={<Button size="sm" className="pointer-events-auto" loading={data.busy} onClick={retry}>Try again</Button>}
              >
                {data.error}{retrying ? ' Datalou keeps trying by itself.' : ''}
              </Notice>
            </div>
          ) : null}
          {intro}
          <div className="relative z-10 mt-5"><HeroSearch areas={view?.areas.slice(0, 5)} onType={setTyped} /></div>
        </Chapter>

        {view ? (
          <>
            <Chapter index={AREAS} title="Areas">
              <h2 className="blocks-display blocks-title">{busiest ? `${busiest.name.replace(/ (\S{1,3})$/, '\u00a0$1')} is the busiest area` : 'No areas were named'}</h2>
              <p className="blocks-lead">{busiest ? `It has ${percent(busiest.count, total)} of the new listings. Each tower is an area, and everywhere else lies behind them.` : 'These listings did not say where they are.'}</p>
              <FactList
                label="Busiest areas" className="blocks-facts-top" onPoint={(test) => pointAt(AREAS, test)}
                items={view.areas.slice(0, 5).map((a) => ({ key: a.key, name: [a.name, a.city].filter(Boolean).join(', '), count: a.count, filters: areaFilters(a), test: (row) => row.areaKey === a.key }))}
              />
            </Chapter>

            <Chapter index={2} title="Hours">
              <h2 className="blocks-display blocks-title">The busiest hour starts at {hourLabel(view.peakHour)}</h2>
              <p className="blocks-lead">
                {n(view.hours[view.peakHour])} {view.hours[view.peakHour] === 1 ? 'listing was' : 'listings were'} posted between {hourLabel(view.peakHour)} and {hourLabel((view.peakHour + 1) % 24)}.
                The blocks stand around a 24 hour clock, and the red hand points to now.
              </p>
            </Chapter>

            <Chapter index={PRICES} title="Prices">
              <h2 className="blocks-display blocks-title">{view.medianPrice ? `Half cost less than ${formatPriceRangeLabel(view.medianPrice)}` : 'No sale prices yet'}</h2>
              <p className="blocks-lead">{view.medianPrice ? 'Listings for sale, cheapest on the left. Rentals and listings without a price wait behind.' : `Nothing for sale had a price ${span}.`}</p>
              {sales.length ? <Budget key={over.id} blocks={sales} onTest={setBudget} /> : null}
            </Chapter>

            <Chapter index={TYPE} title="Property types">
              <h2 className="blocks-display blocks-title">{lead.many} {lead.many === 'Commercial' ? 'leads' : 'lead'} with {percent(lead.count, total)}</h2>
              <p className="blocks-lead">Every type builds itself from its own listings. The more there are, the bigger it gets.</p>
              <FactList
                label="Property types" className="blocks-facts-all" onPoint={(test) => pointAt(TYPE, test)}
                items={view.types.map((t) => ({ key: t.many, name: t.many, count: t.count, color: SERIES[t.slot], filters: t.filter ? { propertyType: t.filter } : null, test: (row) => row.slot === t.slot }))}
              />
            </Chapter>

            <Chapter index={NIGHT} title="Newest listings" night className="blocks-text-last">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                <h2 className="blocks-display blocks-title">Just in</h2>
                <Link to="/search" state={{ filters: {} }} className="blocks-button">View all listings</Link>
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:gap-x-5 lg:grid-cols-3">
                {details.items.map((p, i) => <NewestCard key={p.id} p={p} slotRef={(el) => { slots.current[i] = el }} onOpen={details.open} />)}
              </ul>
            </Chapter>
          </>
        ) : null}
      </div>

      <div className="relative z-10 bg-canvas">
        <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
          <h2 className="blocks-display blocks-title">Your desk</h2>
          <ul className="mt-6 grid gap-x-10 sm:grid-cols-2">
            <Figure to="/favourites" label="Favourites" note={favourites?.failed ? 'Could not be loaded' : 'Listings you saved'} value={known(favourites?.failed ? null : favourites?.total)} />
            <Figure to="/flagged" label="Flagged prices" note="Prices that look wrong" value={known(flagged?.total)} />
            <Figure to="/messages" label="Chats monitored" note={chats?.total != null ? `Of ${n(chats.total)} found` : 'In your WhatsApp'} value={known(chats?.monitored)} />
            <Figure to="/messages" label="Messages saved" note="From your WhatsApp" value={known(chats?.messages)} />
          </ul>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <SavedSearches searches={savedSearches} onRemove={onRemoveSearch} />
            <WhatsAppStatus {...whatsapp} syncedAt={checkedAt} newestListing={rows[0]?.time} />
          </div>
        </div>
      </div>

      <PropertyModal
        property={details.selected}
        onClose={details.close}
        statusOptions={PROPERTY_STATUS_SELECTABLE}
        updatingStatusId={details.updatingStatusId}
        onRequestStatusChange={details.changeStatus}
        favorited={Boolean(details.selected?.isFavourite)}
        onToggleFavorite={details.toggleFavourite}
        onSaveComment={details.saveNote}
        onDeleteComment={details.deleteNote}
        onRefreshComments={details.refreshNotes}
      />
    </div>
  )
}

export default BlockDashboard
