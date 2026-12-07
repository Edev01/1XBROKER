import { memo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Heart, MapPin, Phone, StickyNote } from 'lucide-react'
import { cn } from '../../lib/cn'
import { STATUS_TONES, formatPrice, postedLabel, statusLabel } from '../../utils/propertyFormat'
import { Badge, Card, SkeletonBlock } from '../ui'

/** Fills with a small pop and a ring when a listing is saved. */
export const HeartButton = ({ active, onToggle, className }) => (
  <button
    type="button"
    aria-label={active ? 'Remove from favourites' : 'Add to favourites'}
    title={active ? 'Remove from favourites' : 'Add to favourites'}
    onClick={(event) => {
      event.stopPropagation()
      onToggle()
    }}
    className={cn('relative flex size-10 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-sunken', active ? 'text-danger dark:text-rose-300' : 'text-muted hover:text-ink', className)}
  >
    <AnimatePresence initial={false}>
      {active ? (
        <motion.span
          key="ring"
          aria-hidden="true"
          initial={{ scale: 0.4, opacity: 0.8 }}
          animate={{ scale: 1.1, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-none absolute inset-0 rounded-full border-2 border-current"
        />
      ) : null}
    </AnimatePresence>
    <motion.span initial={false} animate={active ? { scale: [0.7, 1.2, 1] } : { scale: 1 }} transition={{ duration: 0.28 }}>
      <Heart className={cn('size-5', active && 'fill-current')} aria-hidden="true" />
    </motion.span>
  </button>
)

const sizeLabel = ({ area, areaUnit }) => (
  Number(area) > 0 ? `${Number(area).toLocaleString('en-US')} ${areaUnit || ''}`.trim() : ''
)

const Fact = ({ label, value }) => (value ? (
  <div className="min-w-0">
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="truncate text-sm text-ink" title={value}>{value}</dd>
  </div>
) : null)

/** `order` staggers the first cards of a new list. Leave it out to show the card at once. */
const PropertyCard = memo(({ p, onSelect, favorited = false, onToggleFavorite, asBudget = false, order }) => {
  const note = String(p.comments?.[0]?.comment || p.comments?.[0]?.text || '').trim()
  const place = p.city && !String(p.location || '').toLowerCase().includes(p.city.toLowerCase())
    ? [p.location, p.city].filter(Boolean).join(', ')
    : p.location || p.city
  const reference = p.whatsappMessageId ?? p.seqInChat
  const price = formatPrice(p.price, p.purpose, p.priceFormatted, asBudget)

  return (
    <Card
      as="article"
      interactive
      style={order != null && order < 12 ? { animationDelay: `${order * 30}ms` } : undefined}
      className={cn('relative flex h-full flex-col p-4', order != null && order < 12 && 'card-enter')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted">For {p.purpose === 'Buy' ? 'sale' : String(p.purpose || 'sale').toLowerCase()}</span>
        <Badge tone={STATUS_TONES[String(p.status || 'AVAILABLE').toUpperCase()]}>{statusLabel(p.status)}</Badge>
      </div>

      <p className="mt-3 truncate text-xl font-semibold text-ink" title={price}>{price}</p>
      <h3 className="mt-0.5 text-sm font-medium text-ink">
        <button type="button" onClick={() => onSelect(p)} className="max-w-full truncate text-left after:absolute after:inset-0 after:rounded-2xl">
          {p.title}
        </button>
      </h3>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate" title={place}>{place || 'Location not given'}</span>
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3">
        <Fact label="Type" value={[p.type, p.subType].filter(Boolean).join(', ')} />
        <Fact label="Size" value={sizeLabel(p)} />
        <Fact label="Posted" value={postedLabel(p.scrapedAt)} />
        <Fact label="Group" value={p.chatName} />
      </dl>

      {note ? (
        <p className="mt-3 flex items-start gap-1.5 text-sm text-ink" title={note}>
          <StickyNote className="mt-0.5 size-4 shrink-0 text-warning" aria-label="Your note" />
          <span className="line-clamp-2">{note}</span>
        </p>
      ) : null}

      <div className="-mb-2 -mr-2 mt-auto flex items-center justify-between gap-2 pt-3">
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-sm text-ink">
            <Phone className="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="truncate tabular-nums">{p.phone || 'No number given'}</span>
          </span>
          {reference != null && reference !== '' ? <span className="block truncate text-xs text-muted">Ref {reference}</span> : null}
        </span>
        <HeartButton active={favorited} onToggle={() => onToggleFavorite?.(p)} className="z-10" />
      </div>
    </Card>
  )
})
PropertyCard.displayName = 'PropertyCard'

export const PropertyGrid = (props) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" {...props} />
)

export const PropertyGridSkeleton = ({ count = 8 }) => (
  <div role="status" aria-label="Loading properties">
    <PropertyGrid>
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} className="space-y-3 p-4">
          <SkeletonBlock className="h-4 w-20" />
          <SkeletonBlock className="h-7 w-32" />
          <SkeletonBlock className="h-4 w-44 max-w-full" />
          <SkeletonBlock className="h-20 w-full" />
          <SkeletonBlock className="h-9 w-36" />
        </Card>
      ))}
    </PropertyGrid>
  </div>
)

export default PropertyCard
