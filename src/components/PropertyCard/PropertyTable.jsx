import { StickyNote } from 'lucide-react'
import { STATUS_TONES, formatPrice, noteOf, placeLabel, postedLabel, purposeLabel, sizeLabel, statusLabel } from '../../utils/propertyFormat'
import { Badge, SkeletonBlock, Table } from '../ui'
import { HeartButton } from './PropertyCard'
import TypeTile from './TypeTile'

/** The same listings as the cards, one per row. The whole row opens the details. */
const PropertyTable = ({ items, onSelect, onToggleFavorite, asBudget = false }) => (
  <Table
    caption="Listings, newest first"
    rows={items}
    rowKey={(p) => p.id}
    onRowClick={onSelect}
    columns={[
      {
        key: 'title',
        header: 'Property',
        render: (p) => {
          const note = noteOf(p)
          return (
            <span className="flex min-w-0 items-center gap-3">
              <span className="md:max-xl:hidden"><TypeTile property={p} small /></span>
              {/* The click reaches the row, which opens the details */}
              <button type="button" className="max-w-64 truncate text-left font-medium text-ink max-md:text-base" title={p.title}>{p.title}</button>
              {note ? <span title={note} className="shrink-0 text-warning"><StickyNote className="size-4" aria-label={`Your note: ${note}`} /></span> : null}
            </span>
          )
        },
      },
      { key: 'price', header: asBudget ? 'Budget' : 'Price', render: (p) => <span className="whitespace-nowrap font-semibold text-ink">{formatPrice(p.price, p.purpose, p.priceFormatted, asBudget)}</span> },
      { key: 'place', header: 'Location', render: (p) => <span className="block max-w-60 truncate" title={placeLabel(p)}>{placeLabel(p) || 'Not given'}</span> },
      { key: 'size', header: 'Size', render: (p) => <span className="whitespace-nowrap tabular-nums">{sizeLabel(p) || 'Not given'}</span> },
      { key: 'purpose', header: 'Purpose', className: 'md:max-xl:hidden', render: (p) => <span className="whitespace-nowrap">{purposeLabel(p)}</span> },
      { key: 'status', header: 'Status', className: 'md:max-lg:hidden', render: (p) => <Badge tone={STATUS_TONES[String(p.status || 'AVAILABLE').toUpperCase()]} className="whitespace-nowrap">{statusLabel(p.status)}</Badge> },
      { key: 'posted', header: 'Posted', className: 'md:max-xl:hidden', render: (p) => <span className="whitespace-nowrap text-muted">{postedLabel(p.scrapedAt)}</span> },
      { key: 'favourite', header: 'Favourite', hideLabel: true, className: 'md:w-14 md:!py-1.5', render: (p) => <HeartButton active={Boolean(p.isFavourite)} onToggle={() => onToggleFavorite(p)} className="max-md:-ml-2.5" /> },
    ]}
  />
)

export const PropertyTableSkeleton = () => (
  <div role="status" aria-label="Loading properties" className="space-y-2">
    {Array.from({ length: 10 }, (_, i) => <SkeletonBlock key={i} className="h-12" />)}
  </div>
)

export default PropertyTable
