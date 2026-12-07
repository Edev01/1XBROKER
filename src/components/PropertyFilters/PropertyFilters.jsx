import { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronDown, ClipboardList, LayoutGrid, Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { TYPE_LOOKS } from '../PropertyCard/propertyType'
import { Button } from '../ui'
import DropdownPortal from '../ui/DropdownPortal'
import LocationSuggestInput from '../ui/LocationSuggestInput'

const CITIES = ['All Cities', 'Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot']

const TYPES = [
  { value: 'All', label: 'All', icon: LayoutGrid },
  { value: 'House', label: 'Houses', icon: TYPE_LOOKS.House.icon, kinds: ['Single Storey', 'Double Storey', 'Triple Storey', 'Bungalow', 'Villa', 'Farm House'] },
  { value: 'Flat', label: 'Flats', icon: TYPE_LOOKS.Flat.icon, kinds: ['Studio', '1 Bed', '2 Bed', '3 Bed', 'Penthouse', 'Lower Portion', 'Upper Portion'] },
  { value: 'Plot', label: 'Plots', icon: TYPE_LOOKS.Plot.icon, kinds: ['Residential Plot', 'Commercial Plot', 'Agricultural Land', 'Industrial Land'] },
  { value: 'Commercial', label: 'Commercial', icon: TYPE_LOOKS.Commercial.icon, kinds: ['Shop', 'Office', 'Warehouse', 'Factory', 'Building'] },
  { value: 'Requirement', label: 'Buyer requests', icon: ClipboardList },
]
const PURPOSES = [{ value: 'All', label: 'Any' }, { value: 'Buy', label: 'For sale' }, { value: 'Rent', label: 'For rent' }]

const LAKH = 1e5
const CRORE = 1e7
const SALE_PRICES = [
  ['Up to 50 Lakh', '', 50 * LAKH], ['50 Lakh to 1 Crore', 50 * LAKH, CRORE], ['1 to 2 Crore', CRORE, 2 * CRORE],
  ['2 to 5 Crore', 2 * CRORE, 5 * CRORE], ['5 to 10 Crore', 5 * CRORE, 10 * CRORE], ['Over 10 Crore', 10 * CRORE, ''],
]
const RENTS = [
  ['Up to 50,000', '', 50000], ['50,000 to 1 Lakh', 50000, LAKH], ['1 to 2 Lakh', LAKH, 2 * LAKH],
  ['2 to 5 Lakh', 2 * LAKH, 5 * LAKH], ['Over 5 Lakh', 5 * LAKH, ''],
]
const PRICE_UNITS = { Thousand: 1000, Lakh: LAKH, Crore: CRORE }
const SIZES = [['Up to 5 Marla', '', 5], ['5 to 10 Marla', 5, 10], ['10 Marla to 1 Kanal', 10, 20], ['Over 1 Kanal', 20, '']]
const AREA_UNITS = ['Marla', 'Kanal', 'Sq. Yd.', 'Sq. Ft.']

export const formatPriceRangeLabel = (val) => {
  if (!val || val === '0' || val === 0) return '0'
  const num = Number(val)
  if (num >= CRORE) return `${(num / CRORE).toFixed(1).replace(/\.0$/, '')} Cr`
  if (num >= LAKH) return `${(num / LAKH).toFixed(0)} Lac`
  return num.toLocaleString()
}

export const DEFAULT_FILTERS = {
  purpose: 'All',
  city: 'All Cities',
  status: 'ALL',
  location: '',
  propertyType: 'All',
  propertySubType: '',
  priceFlagged: false,
  priceMin: '',
  priceMax: '',
  areaMin: '',
  areaMax: '',
  areaUnit: 'Sq. Ft.',
  sortBy: 'Newest First',
}

const rangeLabel = (min, max, format, unit = '') => {
  if (!min && !max) return ''
  const text = min && max ? `${format(min)} to ${format(max)}` : min ? `From ${format(min)}` : `Up to ${format(max)}`
  return `${text}${unit}`
}

/** Rounded button that opens a small panel. Shows the chosen value, with a way to remove it. */
const FilterPill = ({ label, value, onClear, width = 300, className, children }) => {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)
  const buttonRef = useRef(null)
  const menuRef = useRef(null)

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const frame = requestAnimationFrame(() => {
      const menu = menuRef.current
      const target = menu?.querySelector('[aria-pressed="true"]') || menu?.querySelector('button, input')
      target?.focus({ preventScroll: true })
    })
    const onPointer = (event) => {
      if (!anchorRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={anchorRef} className={cn('flex h-10 shrink-0 items-center rounded-full border text-sm font-medium transition-colors duration-150', value ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface text-ink hover:border-ink', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `${label}: ${value}` : label}
        onClick={() => setOpen((v) => !v)}
        className={cn('flex h-full items-center gap-1.5 whitespace-nowrap rounded-full pl-4', value ? 'pr-1' : 'pr-3')}
      >
        {value || label}
        {value ? null : <ChevronDown className={cn('size-4 transition-transform duration-150', open && 'rotate-180')} aria-hidden="true" />}
      </button>
      {value ? (
        <button type="button" onClick={onClear} aria-label={`Remove ${label.toLowerCase()} filter`} className="mr-1 flex size-8 items-center justify-center rounded-full hover:bg-white/20">
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
      <DropdownPortal anchorRef={anchorRef} menuRef={menuRef} open={open} minWidth={width} maxMenuHeight={460}>
        <div role="dialog" aria-label={label} style={{ maxHeight: 'var(--dropdown-max-h)' }} className="mt-1 animate-fadeIn overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-4 text-ink shadow-xl">
          {children(close)}
        </div>
      </DropdownPortal>
    </div>
  )
}

/** `options` is a list of { key, label, active, values }. Choosing one applies `values` and closes the panel. */
const Choices = ({ options, columns = 2, onChoose }) => (
  <div className={cn('grid gap-2', columns === 2 && 'grid-cols-2')}>
    {options.map(({ key, label, active, values }) => (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        onClick={() => onChoose(values)}
        className={cn('min-h-10 rounded-md border px-3 py-2 text-left text-sm font-medium transition-colors duration-150', active ? 'border-primary bg-primary text-white' : 'border-line text-ink hover:border-accent-deep hover:bg-sunken')}
      >
        {label}
      </button>
    ))}
  </div>
)

/** Typed minimum and maximum with a choice of unit. */
const CustomRange = ({ name, from: givenFrom, to: givenTo, units, unit: givenUnit, onApply }) => {
  const [unit, setUnit] = useState(givenUnit)
  const [from, setFrom] = useState(givenFrom)
  const [to, setTo] = useState(givenTo)
  const wrong = from && to && Number(from) > Number(to)
  const field = 'h-11 w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted'
  return (
    <form
      noValidate
      className="mt-4 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!wrong) onApply({ from, to, unit })
      }}
    >
      <div role="group" aria-label={`${name} unit`} className="flex rounded-md bg-sunken p-1">
        {units.map((u) => (
          <button key={u} type="button" aria-pressed={u === unit} onClick={() => setUnit(u)} className={cn('h-8 flex-1 whitespace-nowrap rounded-md px-2 text-sm font-medium', u === unit ? 'bg-surface text-ink shadow-sm' : 'text-ink/80 hover:text-ink')}>{u}</button>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <input type="number" inputMode="decimal" min="0" step="any" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="From" aria-label={`Minimum ${name.toLowerCase()} in ${unit}`} className={field} />
        <span className="text-sm text-muted">to</span>
        <input type="number" inputMode="decimal" min="0" step="any" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Any" aria-label={`Maximum ${name.toLowerCase()} in ${unit}`} className={field} />
      </div>
      {wrong ? <p role="alert" className="mt-2 text-sm text-danger dark:text-rose-300">The first number must be smaller than the second.</p> : null}
      <Button type="submit" className="mt-3 w-full">Show listings</Button>
    </form>
  )
}

const priceUnitFor = ({ priceMin, priceMax, purpose }) => {
  const largest = Number(priceMax || priceMin)
  if (!largest) return purpose === 'Rent' ? 'Thousand' : 'Crore'
  return largest >= CRORE ? 'Crore' : largest >= LAKH ? 'Lakh' : 'Thousand'
}

const same = (a, b) => String(a ?? '') === String(b ?? '')

/** Search bar and filters. Every choice takes effect at once. Typed text waits for Enter or Search. */
const PropertyFilters = ({ filters, setFilters, onSearch, saved = false, onToggleSaved }) => {
  const apply = (values) => onSearch({ ...filters, status: 'ALL', ...values })
  const type = TYPES.find((t) => t.value === filters.propertyType) || TYPES[0]
  const city = filters.city && filters.city !== 'All Cities' ? filters.city : ''
  const purpose = filters.purpose === 'All' ? '' : PURPOSES.find((p) => p.value === filters.purpose)?.label
  const hasArea = Boolean(filters.areaMin || filters.areaMax)
  const anyFilter = Boolean(filters.location || city || purpose || filters.priceMin || filters.priceMax || hasArea || type.value !== 'All')
  // Sale prices make no sense for rent, so the price goes when the purpose changes
  const purposeValues = (value) => (value === filters.purpose ? {} : { purpose: value, priceMin: '', priceMax: '' })
  const priceUnit = priceUnitFor(filters)
  const inUnit = (value) => (value ? String(Number(value) / PRICE_UNITS[priceUnit]) : '')

  return (
    <>
      <div className="on-navy relative bg-navy px-4 pb-20 pt-10 dark:bg-transparent text-center text-white sm:pt-12">
        <div className="hero-backdrop pointer-events-none absolute inset-0 overflow-hidden dark:[mask-image:linear-gradient(#000_45%,transparent)]" aria-hidden="true" />
        <h1 className="banner-enter relative text-2xl font-semibold tracking-tight sm:text-[2rem] sm:leading-10">Find the right property</h1>
        <p style={{ '--step': 1 }} className="banner-enter relative mt-2 text-base text-slate-200">Every listing from your WhatsApp groups, in one place.</p>
      </div>

      {/* Floats over the listings while they scroll */}
      <div className="pointer-events-none sticky top-0 z-30 -mt-14 px-4 py-4 sm:px-6">
        <div role="search" className="content-enter pointer-events-auto mx-auto flex max-w-4xl items-center gap-1 rounded-full border border-line bg-surface p-2 shadow-xl transition focus-within:border-accent-deep">
          <LocationSuggestInput
            value={filters.location}
            onChange={(location) => setFilters((prev) => ({ ...prev, location }))}
            onPick={(location) => apply({ location })}
            onSubmit={() => apply()}
            onClear={() => apply({ location: '' })}
            filters={filters}
            label="Area, society or phase"
            placeholder="Where? Try DHA Phase 6"
            className="min-w-0 flex-1"
            inputClassName="h-12 w-full rounded-full bg-transparent pl-12 pr-12 text-base text-ink placeholder:text-muted"
          />
          <div role="group" aria-label="Purpose" className="hidden shrink-0 gap-1 border-l border-line px-2 md:flex">
            {PURPOSES.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={filters.purpose === value} onClick={() => apply(purposeValues(value))} className={cn('h-10 rounded-full px-4 text-sm font-medium transition-colors duration-150', filters.purpose === value ? 'bg-sunken text-ink' : 'text-muted hover:text-ink')}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={() => apply()} aria-label="Search" className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-3.5 text-base font-medium text-white transition duration-150 hover:bg-primary-hover active:scale-[0.98] sm:px-6">
            <Search className="size-5" aria-hidden="true" /><span className="max-sm:hidden">Search</span>
          </button>
        </div>

      </div>

      <div className="content-enter mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 lg:px-8">
        <div role="group" aria-label="Property type" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:justify-center sm:gap-2 sm:px-0">
          {TYPES.map(({ value, label, icon: Icon }) => {
            const active = type.value === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => apply({ propertyType: value, propertySubType: '' })}
                style={{ '--tone': TYPE_LOOKS[value]?.tone || 'var(--color-chart)' }}
                className={cn('group flex w-24 shrink-0 whitespace-nowrap sm:w-28 flex-col items-center gap-2 rounded-xl py-2 text-sm font-medium transition-colors duration-150', active ? 'text-ink' : 'text-muted hover:text-ink')}
              >
                <span className={cn('tone-tile type-tile flex size-14 items-center justify-center rounded-2xl', active && 'type-tile-active')}><Icon className="size-6" strokeWidth={1.75} aria-hidden="true" /></span>
                {label}
              </button>
            )
          })}
          </div>

          <div role="group" aria-label="Filters" className="no-scrollbar -mx-4 mt-5 flex items-center gap-3 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
            <FilterPill label="Purpose" value={purpose} onClear={() => apply(purposeValues('All'))} width={220} className="md:hidden">
              {(close) => (
                <Choices columns={1} onChoose={(values) => { apply(values); close() }} options={PURPOSES.map(({ value, label }) => ({ key: value, label, active: filters.purpose === value, values: purposeValues(value) }))} />
              )}
            </FilterPill>
            <FilterPill label="City" value={city} onClear={() => apply({ city: 'All Cities' })}>
              {(close) => (
                <Choices onChoose={(values) => { apply(values); close() }} options={CITIES.map((name) => ({ key: name, label: name === 'All Cities' ? 'All cities' : name, active: filters.city === name, values: { city: name } }))} />
              )}
            </FilterPill>
            {type.kinds ? (
              <FilterPill label="Kind" value={filters.propertySubType} onClear={() => apply({ propertySubType: '' })}>
                {(close) => (
                  <Choices onChoose={(values) => { apply(values); close() }} options={['', ...type.kinds].map((kind) => ({ key: kind, label: kind || 'Any kind', active: same(filters.propertySubType, kind), values: { propertySubType: kind } }))} />
                )}
              </FilterPill>
            ) : null}
            <FilterPill label="Price" value={rangeLabel(filters.priceMin, filters.priceMax, formatPriceRangeLabel)} onClear={() => apply({ priceMin: '', priceMax: '' })} width={340}>
              {(close) => {
                const choose = (values) => { apply(values); close() }
                return (
                  <>
                    <Choices onChoose={choose} options={(filters.purpose === 'Rent' ? RENTS : SALE_PRICES).map(([label, min, max]) => ({ key: label, label, active: same(filters.priceMin, min) && same(filters.priceMax, max), values: { priceMin: String(min), priceMax: String(max) } }))} />
                    <CustomRange
                      name="Price"
                      from={inUnit(filters.priceMin)}
                      to={inUnit(filters.priceMax)}
                      units={Object.keys(PRICE_UNITS)}
                      unit={priceUnit}
                      onApply={({ from, to, unit }) => {
                        const rupees = (value) => (value ? String(Math.round(Number(value) * PRICE_UNITS[unit])) : '')
                        choose({ priceMin: rupees(from), priceMax: rupees(to) })
                      }}
                    />
                  </>
                )
              }}
            </FilterPill>
            <FilterPill label="Size" value={rangeLabel(filters.areaMin, filters.areaMax, String, ` ${filters.areaUnit}`)} onClear={() => apply({ areaMin: '', areaMax: '', areaUnit: DEFAULT_FILTERS.areaUnit })} width={340}>
              {(close) => {
                const choose = (values) => { apply(values); close() }
                return (
                  <>
                    <Choices onChoose={choose} options={SIZES.map(([label, min, max]) => ({ key: label, label, active: filters.areaUnit === 'Marla' && same(filters.areaMin, min) && same(filters.areaMax, max), values: { areaMin: String(min), areaMax: String(max), areaUnit: 'Marla' } }))} />
                    <CustomRange
                      name="Size"
                      from={filters.areaMin}
                      to={filters.areaMax}
                      units={AREA_UNITS}
                      unit={hasArea ? filters.areaUnit : 'Marla'}
                      onApply={({ from, to, unit }) => choose({ areaMin: from, areaMax: to, areaUnit: from || to ? unit : DEFAULT_FILTERS.areaUnit })}
                    />
                  </>
                )
              }}
            </FilterPill>
            {anyFilter ? (
              <button type="button" onClick={() => onSearch({ ...DEFAULT_FILTERS })} className="h-10 shrink-0 whitespace-nowrap rounded-full px-2 text-sm font-medium text-link hover:underline">Clear all</button>
            ) : null}
            {onToggleSaved && (anyFilter || saved) ? (
              <button type="button" onClick={onToggleSaved} aria-pressed={saved} className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm font-medium text-link hover:underline">
                <Bookmark className={cn('size-4', saved && 'fill-current')} aria-hidden="true" />{saved ? 'Search saved' : 'Save this search'}
              </button>
            ) : null}
          </div>
      </div>
    </>
  )
}

export default PropertyFilters
