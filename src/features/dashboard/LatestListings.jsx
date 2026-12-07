import { MessageCircle } from 'lucide-react'
import TypeTile from '../../components/PropertyCard/TypeTile'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import { Badge, Button, EmptyState, SkeletonBlock } from '../../components/ui'
import { PROPERTY_STATUS_SELECTABLE } from '../../api'
import { STATUS_TONES, formatPrice, placeLabel, postedLabel, statusLabel } from '../../utils/propertyFormat'
import { Panel, PanelLink } from './Panel'
import { usePropertyDetails } from './usePropertyDetails'

/** One line per listing: what, where and the price. The rest is in the details. */
const ListingRow = ({ p, onSelect }) => {
  const status = String(p.status || 'AVAILABLE').toUpperCase()
  const place = placeLabel(p)
  return (
    <li className="relative -mx-2 flex items-center gap-4 rounded-xl px-2 py-3.5 transition-colors duration-150 hover:bg-sunken/60">
      <TypeTile property={p} />
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 text-base font-medium text-ink">
              <button type="button" onClick={() => onSelect(p)} className="block max-w-full truncate text-left after:absolute after:inset-0 after:rounded-md">{p.title}</button>
            </h3>
            {status === 'AVAILABLE' ? null : <Badge tone={STATUS_TONES[status]}>{statusLabel(status)}</Badge>}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted" title={place}>{place}</p>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2 sm:mt-0 sm:block sm:shrink-0 sm:text-right">
          <p className="font-semibold text-ink">{formatPrice(p.price, p.purpose, p.priceFormatted)}</p>
          <p className="text-sm text-muted sm:mt-0.5">{p.purpose === 'Rent' ? 'Rent' : 'Sale'}, {postedLabel(p.scrapedAt).replace(/^Just/, 'just')}</p>
        </div>
      </div>
    </li>
  )
}

const LatestListings = ({ latest, error, onRetry, setToast, order }) => {
  const details = usePropertyDetails(latest, setToast)
  return (
    <Panel
      title="Latest listings"
      className="flex h-full flex-col"
      order={order}
      actions={latest?.length ? <PanelLink to="/search" state={{ filters: {} }}>View all</PanelLink> : null}
    >
      {latest == null && error ? (
        <EmptyState title="Listings could not be loaded" description={error} action={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
      ) : latest == null ? (
        <div role="status" aria-label="Loading latest listings" className="space-y-4">
          {[1, 2, 3, 4, 5, 6].map((n) => <SkeletonBlock key={n} className="h-14" />)}
        </div>
      ) : !latest.length ? (
        <EmptyState
          icon={MessageCircle}
          title="No listings yet"
          description="Choose which WhatsApp groups to monitor. Their listings will appear here."
          action={<PanelLink to="/messages">Choose groups</PanelLink>}
        />
      ) : (
        <ul className="-my-1 flex flex-1 flex-col justify-between gap-1">{details.items.map((p) => <ListingRow key={p.id} p={p} onSelect={details.open} />)}</ul>
      )}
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
    </Panel>
  )
}

export default LatestListings
