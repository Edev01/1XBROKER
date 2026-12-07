import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { LetterBox } from '../../components/town/Landmarks'
import { Badge, IconButton } from '../../components/ui'
import { Panel, PanelLink } from './Panel'
import { describeSearch } from './searchStore'
import { searchPage } from './searchPage'

const CHECK_LIMIT = 100

/** Listings posted since each search was saved or last run, by search id. A failed check is left out. */
const useNewMatches = (searches) => {
  const [counts, setCounts] = useState({})
  const key = searches.map((s) => `${s.id}:${s.seenAt}`).join('|')
  useEffect(() => {
    let live = true
    const check = async () => {
      // One at a time, so the dashboard never floods the server
      for (const search of searches) {
        if (!live) return
        try {
          const { items, cursor } = await searchPage({ ...search.filters, limit: CHECK_LIMIT, offset: 0, skipCount: true })
          const count = items.filter((item) => item.time > search.seenAt).length
          if (live) setCounts((prev) => ({ ...prev, [search.id]: { count, more: Boolean(cursor) && count === items.length } }))
        } catch { /* no count is shown */ }
      }
    }
    check()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` changes whenever the list does
  }, [key])
  return counts
}

const SavedSearches = ({ searches, onRemove, order }) => {
  const counts = useNewMatches(searches)
  return (
    <Panel title="Saved searches" order={order} actions={<LetterBox waiting={searches.some((s) => counts[s.id]?.count)} />}>
      {searches.length ? (
        <ul className="-my-2 divide-y divide-line">
          {searches.map((search) => {
            const { title, detail } = describeSearch(search.filters)
            const found = counts[search.id]
            return (
              <li key={search.id} className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink" title={title}>{title}</span>
                  {detail ? <span className="block truncate text-xs text-muted" title={detail}>{detail}</span> : null}
                  {found ? (
                    <Badge tone={found.count ? 'info' : 'neutral'} className="mt-1">
                      {found.count ? `${found.count}${found.more ? '+' : ''} new` : 'Nothing new'}
                    </Badge>
                  ) : null}
                </span>
                <Link
                  to="/search"
                  state={{ filters: search.filters }}
                  aria-label={`Run ${title}`}
                  className="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium text-ink transition hover:border-accent-deep hover:bg-sunken active:scale-[0.98]"
                >
                  Run
                </Link>
                <IconButton icon={X} label={`Remove ${title}`} className="!size-9" onClick={() => onRemove(search)} />
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">
          Run a search and choose Save this search. You will see here when it has new matches. <PanelLink to="/search">Start a search</PanelLink>
        </p>
      )}
    </Panel>
  )
}

export default SavedSearches
