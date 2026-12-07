import { cn } from '../../lib/cn'
import { lookOf } from './propertyType'

/** Coloured tile with the property's icon. The title beside it says the same in words. */
const TypeTile = ({ property, small = false }) => {
  const { icon: Icon, tone } = lookOf(property)
  return (
    <span style={{ '--tone': tone }} className={cn('tone-tile flex shrink-0 items-center justify-center', small ? 'size-9 rounded-lg' : 'size-12 rounded-xl')} aria-hidden="true">
      <Icon className={small ? 'size-[1.125rem]' : 'size-6'} strokeWidth={1.75} />
    </span>
  )
}

export default TypeTile
