import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, LoaderCircle, Rows3, SearchX } from 'lucide-react'
import PropertyCard, { PropertyGrid, PropertyGridSkeleton } from '../../components/PropertyCard/PropertyCard'
import PropertyTable, { PropertyTableSkeleton } from '../../components/PropertyCard/PropertyTable'
import { Button, EmptyState, Notice } from '../../components/ui'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import { mlSearchApi, propertyApi, PROPERTY_STATUS_SELECTABLE } from '../../api'
import { usePropertyDetails } from '../../features/dashboard/usePropertyDetails'
import { cn } from '../../lib/cn'
import { syncPropertiesFromApi } from '../../utils/propertySync'
import { normalizeFilterProperty, normalizeMLResult, parseMLSearchResults } from '../../utils/searchResults'

const FIRST_PAGE = 30
const NEXT_PAGE = 40
/** Pages read in a row without showing anything new before the person has to ask for more. */
const MAX_EMPTY_PAGES = 4

function areaNameMatches(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
}

const AreaChips = ({ areas, selected, onSelect }) => (areas.length ? (
  <div role="group" aria-label="Narrow by area" className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
    {areas.map((area) => {
      const active = areaNameMatches(selected, area)
      return (
        <button
          key={area}
          type="button"
          aria-pressed={active}
          onClick={() => onSelect(active ? '' : area)}
          className={cn('h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm transition-colors duration-150', active ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink hover:border-accent-deep')}
        >
          {area}
        </button>
      )
    })}
  </div>
) : null)

const VIEW_KEY = 'datalou_results_view'
const VIEWS = [{ id: 'cards', label: 'Cards', icon: LayoutGrid }, { id: 'table', label: 'Table', icon: Rows3 }]

/** Cards unless the person chose the table before. */
const useResultsView = () => {
  const [view, setView] = useState(() => (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards'))
  return [view, (next) => {
    setView(next)
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* the choice lasts for this visit */ }
  }]
}

const ViewToggle = ({ view, onChange }) => (
  <div role="group" aria-label="Show results as" className="flex gap-1 rounded-full bg-sunken p-1">
    {VIEWS.map(({ id, label, icon: Icon }) => (
      <button
        key={id}
        type="button"
        aria-pressed={view === id}
        onClick={() => onChange(id)}
        className={cn('flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors duration-150', view === id ? 'bg-primary text-white' : 'text-muted hover:text-ink')}
      >
        <Icon className="size-4" aria-hidden="true" />{label}
      </button>
    ))}
  </div>
)

const readPage = (res) => {
  const found = parseMLSearchResults(res)
  const items = found.length
    ? found.map(normalizeMLResult)
    : (res?.data?.properties || res?.properties || []).map(normalizeFilterProperty)
  const more = res?.hasMore === true || res?.data?.hasMore === true
  const total = Number(res?.totalMatched ?? res?.count ?? res?.data?.totalMatched ?? res?.data?.total)
  return {
    items: syncPropertiesFromApi(items),
    // Prefer the server total; only fall back to page size when the API omitted it.
    total: Number.isFinite(total) ? total : items.length,
    areas: (res?.phaseAreas || res?.data?.phaseAreas || []).filter((name) => String(name || '').trim()),
    cursor: more ? Number(res?.nextCursor ?? res?.data?.nextCursor) || null : null,
  }
}

const EMPTY = { items: [], total: 0, cursor: null }

/** Listings for one set of filters, newest first. More are read only as the person scrolls. */
const Results = ({ filters, favourites, setToast }) => {
  const [view, setView] = useResultsView()
  const [area, setArea] = useState({ filters, name: '' })
  const areaName = area.filters === filters ? area.name : ''
  const [areas, setAreas] = useState([])
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [emptyPages, setEmptyPages] = useState(0)
  const requestRef = useRef(null)
  const endRef = useRef(null)
  const requirementOnly = filters.propertyType === 'Requirement'

  const fetchPage = useCallback(async (page, signal) => {
    const request = { ...filters, location: areaName || filters.location || '', ...page }
    try {
      return readPage(await mlSearchApi.dashboardSearch(request, { signal }))
    } catch (err) {
      if (signal.aborted || err.status === 401 || err.status === 402) throw err
      return readPage(await propertyApi.filterProperties(request, { signal }))
    }
  }, [filters, areaName])

  useEffect(() => {
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setLoadingMore(false)
    setError('')
    setMoreError('')
    setEmptyPages(0)
    fetchPage({ limit: FIRST_PAGE, offset: 0, skipCount: false }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        setData(page)
        // The chips of the wider search stay while one of them is chosen
        if (!areaName) setAreas(page.areas)
        setLoading(false)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setData(EMPTY)
        setError(err instanceof TypeError ? "Datalou can't reach the server. Check your internet connection." : err.message || 'The search did not finish.')
        setLoading(false)
      })
    return () => controller.abort()
  }, [fetchPage, areaName, attempt])

  const loadMore = useCallback(async () => {
    const { signal } = requestRef.current
    setLoadingMore(true)
    setMoreError('')
    try {
      const page = await fetchPage({ limit: NEXT_PAGE, offset: data.items.length, skipCount: true, afterId: data.cursor }, signal)
      if (signal.aborted) return
      const have = new Set(data.items.map((p) => p.id))
      const fresh = page.items.filter((p) => p.id != null && !have.has(p.id))
      setEmptyPages((count) => (fresh.length ? 0 : count + 1))
      // Keep the first-page server total; later pages use skipCount and may omit it.
      setData((prev) => ({
        ...prev,
        items: [...prev.items, ...fresh],
        cursor: page.cursor && page.cursor < data.cursor ? page.cursor : null,
      }))
    } catch (err) {
      if (!signal.aborted) setMoreError(err.message || 'The server did not answer.')
    } finally {
      if (!signal.aborted) setLoadingMore(false)
    }
  }, [data, fetchPage])

  const canLoad = Boolean(data.cursor) && !loading && !loadingMore && !moreError
  useEffect(() => {
    if (!canLoad || emptyPages >= MAX_EMPTY_PAGES || !endRef.current) return undefined
    // Starts well before the end is reached, so scrolling rarely has to wait
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMore(), { root: document.getElementById('main'), rootMargin: '900px' })
    observer.observe(endRef.current)
    return () => observer.disconnect()
  }, [canLoad, emptyPages, loadMore])

  // The search answer can leave out hearts and notes. The favourites list has them.
  const source = useMemo(() => {
    const saved = new Map((favourites || []).map((p) => [String(p.id), p]))
    return data.items.map((p) => {
      const match = saved.get(String(p.id))
      return match ? { ...p, isFavourite: true, comments: match.comments?.length ? match.comments : p.comments } : p
    })
  }, [data.items, favourites])
  const details = usePropertyDetails(source, setToast)
  const items = details.items
  const total = data.total
  const firstLoad = loading && !items.length

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-8 sm:px-6 lg:px-8">
      {error ? (
        <Notice tone="danger" title="Listings could not be loaded" action={<Button size="sm" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}>{error}</Notice>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-h-7 flex-wrap items-baseline gap-x-3" aria-live="polite">
            <h2 className="text-xl font-semibold tracking-tight">
              {loading ? 'Searching…' : `${total.toLocaleString('en-US')} result${total === 1 ? '' : 's'}`}
            </h2>
            {!loading && total ? <p className="text-sm text-muted">Newest first</p> : null}
          </div>
          <ViewToggle view={view} onChange={setView} />
        </div>
      )}
      <AreaChips areas={areas} selected={areaName} onSelect={(name) => setArea({ filters, name })} />

      <div className={cn('mt-6 transition-opacity duration-200', loading && !firstLoad && 'opacity-60')} aria-busy={loading}>
        {firstLoad ? (view === 'table' ? <PropertyTableSkeleton /> : <PropertyGridSkeleton />) : items.length && view === 'table' ? (
          <PropertyTable items={items} onSelect={details.open} onToggleFavorite={details.toggleFavourite} asBudget={requirementOnly} />
        ) : items.length ? (
          <PropertyGrid>
            {items.map((p, index) => (
              <PropertyCard key={p.id} p={p} order={index} onSelect={details.open} favorited={Boolean(p.isFavourite)} onToggleFavorite={details.toggleFavourite} asBudget={requirementOnly} />
            ))}
          </PropertyGrid>
        ) : error || data.cursor ? null : (
          <EmptyState
            icon={SearchX}
            title={filters.priceFlagged ? 'No flagged prices' : 'No properties found'}
            description={filters.priceFlagged
              ? 'Listings with a price that looks wrong will appear here.'
              : 'Try removing a filter, widening the price range or searching a nearby area.'}
          />
        )}
      </div>

      {data.cursor && !loading ? (
        <div ref={endRef} className="flex min-h-20 items-center justify-center pt-6 text-sm text-muted">
          {moreError ? (
            <span className="flex flex-wrap items-center justify-center gap-3">More listings could not be loaded. <Button size="sm" variant="secondary" onClick={loadMore}>Try again</Button></span>
          ) : loadingMore || emptyPages < MAX_EMPTY_PAGES ? (
            <span role="status" className="flex items-center gap-2"><LoaderCircle className="size-5 animate-spin" aria-hidden="true" />Loading more</span>
          ) : <Button variant="secondary" onClick={loadMore}>Keep looking</Button>}
        </div>
      ) : null}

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
        asBudget={requirementOnly}
      />
    </div>
  )
}

export default Results
