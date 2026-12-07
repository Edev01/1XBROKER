import { memo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Heart, MapPin, StickyNote } from 'lucide-react'
import { cn } from '../../lib/cn'
import { STATUS_TONES, formatPrice, noteOf, placeLabel, postedLabel, purposeLabel, sizeLabel, statusLabel } from '../../utils/propertyFormat'
import { Badge, Card, SkeletonBlock } from '../ui'
import { lookOf } from './propertyType'
import TypeTile from './TypeTile'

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

/**
 * Price first, then what it is and where. A click anywhere opens the details.
 * `order` staggers the first cards of a new list.
 */
const PropertyCard = memo(({ p, onSelect, favorited = false, onToggleFavorite, asBudget = false, order }) => {
  const note = noteOf(p)
  const place = placeLabel(p)
  const price = formatPrice(p.price, p.purpose, p.priceFormatted, asBudget)
  const status = String(p.status || 'AVAILABLE').toUpperCase()

  return (
    <Card
      as="article"
      onClick={() => onSelect(p)}
      style={{ '--tone': lookOf(p).tone, ...(order != null && order < 12 ? { animationDelay: `${order * 30}ms` } : {}) }}
      className={cn('tone-card glow-card relative flex h-full cursor-pointer flex-col p-6', order != null && order < 12 && 'card-enter')}
    >
      <div className="flex items-center gap-3">
        <TypeTile property={p} />
        <span className="min-w-0 flex-1 truncate text-sm text-muted">{purposeLabel(p)}</span>
        {status === 'AVAILABLE' ? null : <Badge tone={STATUS_TONES[status]}>{statusLabel(p.status)}</Badge>}
        <HeartButton active={favorited} onToggle={() => onToggleFavorite?.(p)} className="z-10 -mr-2" />
      </div>

      <p className="mt-6 truncate text-[1.75rem] leading-9 font-semibold tracking-tight text-ink" title={price}>{price}</p>
      <h3 className="mt-1 text-base font-medium text-ink">
        {/* For the keyboard. The click reaches the card. */}
        <button type="button" className="line-clamp-2 text-left">{p.title}</button>
      </h3>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate" title={place}>{place || 'Location not given'}</span>
      </p>
      {note ? (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-ink" title={note}>
          <StickyNote className="size-4 shrink-0 text-warning" aria-label="Your note" />
          <span className="truncate">{note}</span>
        </p>
      ) : null}

      <p className="mt-auto flex justify-between gap-3 pt-6 text-sm text-muted">
        <span className="truncate">{sizeLabel(p)}</span>
        <span className="shrink-0">{postedLabel(p.scrapedAt)}</span>
      </p>
    </Card>
  )
})
PropertyCard.displayName = 'PropertyCard'

export const PropertyGrid = (props) => (
  <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 xl:grid-cols-3" {...props} />
)

export const PropertyGridSkeleton = ({ count = 6 }) => (
  <div role="status" aria-label="Loading properties">
    <PropertyGrid>
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} className="space-y-4 p-6">
          <SkeletonBlock className="size-12" />
          <SkeletonBlock className="h-8 w-40" />
          <SkeletonBlock className="h-5 w-52 max-w-full" />
          <SkeletonBlock className="h-4 w-44 max-w-full" />
        </Card>
      ))}
    </PropertyGrid>
  </div>
)

export default PropertyCard
