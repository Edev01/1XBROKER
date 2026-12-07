import { MessageCircle } from 'lucide-react'
import { lookOf } from '../../components/PropertyCard/propertyType'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import Lot from '../../components/town/Lot'
import { Badge, Button, EmptyState, SkeletonBlock } from '../../components/ui'
import { PROPERTY_STATUS_SELECTABLE } from '../../api'
import { STATUS_TONES, formatPrice, placeLabel, postedLabel, statusLabel } from '../../utils/propertyFormat'
import { Panel, PanelLink } from './Panel'
import { usePropertyDetails } from './usePropertyDetails'

/** Every listing is a building on its own land. A line on phones, a tile on wider screens. */
const ListingTile = ({ p, order, onSelect }) => {
  const { kind, tone } = lookOf(p)
  const status = String(p.status || 'AVAILABLE').toUpperCase()
  const place = placeLabel(p)
  const price = formatPrice(p.price, p.purpose, p.priceFormatted)
  return (
    <li style={{ '--tone': tone }} className="tone-card glow-card lot-card flex min-w-0 items-center overflow-hidden rounded-2xl border border-line bg-surface sm:flex-col sm:items-stretch">
      <Lot kind={kind} property={p} order={order} newest={order === 0} className="lot-sky max-sm:!bg-none h-28 w-28 shrink-0 sm:h-auto sm:min-h-36 sm:w-full sm:flex-1" />
      <div className="min-w-0 flex-1 px-4 py-3 sm:flex-none">
        <p className="truncate text-lg font-semibold tracking-tight text-ink" title={price}>{price}</p>
        <h3 className="min-w-0 text-sm font-medium text-ink">
          <button type="button" onClick={() => onSelect(p)} title={p.title} className="block max-w-full truncate text-left after:absolute after:inset-0 after:z-10 after:rounded-2xl">{p.title}</button>
        </h3>
        <p className="truncate text-sm text-muted" title={place}>{place}</p>
        <p className="mt-1.5 text-xs text-muted">{p.purpose === 'Rent' ? 'Rent' : 'Sale'}, {postedLabel(p.scrapedAt).replace(/^Just/, 'just')}</p>
      </div>
      {status === 'AVAILABLE' ? null : <span className="absolute right-3 top-3"><Badge tone={STATUS_TONES[status]}>{statusLabel(status)}</Badge></span>}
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
      description={latest?.length ? 'The red light marks the newest' : undefined}
      actions={latest?.length ? <PanelLink to="/search" state={{ filters: {} }}>View all</PanelLink> : null}
    >
      {latest == null && error ? (
        <EmptyState title="Listings could not be loaded" description={error} action={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
      ) : latest == null ? (
        <div role="status" aria-label="Loading latest listings" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => <SkeletonBlock key={n} className="h-28 !rounded-2xl sm:h-60" />)}
        </div>
      ) : !latest.length ? (
        <EmptyState
          icon={MessageCircle}
          title="No listings yet"
          description="Choose which WhatsApp groups to monitor. Their listings will appear here."
          action={<PanelLink to="/messages">Choose groups</PanelLink>}
        />
      ) : (
        <ul className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{details.items.map((p, i) => <ListingTile key={p.id} p={p} order={i} onSelect={details.open} />)}</ul>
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
