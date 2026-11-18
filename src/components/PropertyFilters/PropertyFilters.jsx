import { useEffect } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import CustomDropdown from '../ui/CustomDropdown'
import LocationSuggestInput from '../ui/LocationSuggestInput'
import PriceRangeDropdown from '../ui/PriceRangeDropdown'
import InfoTooltip from '../ui/InfoTooltip'

const CITIES = ['All Cities', 'Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot']

const PROPERTY_TYPES = {
  All: [],
  House: ['Standard', 'Single Storey', 'Double Storey', 'Triple Storey', 'Bungalow', 'Villa', 'Farm House'],
  Flat: ['Standard', 'Studio', '1 Bed', '2 Bed', '3 Bed', 'Penthouse', 'Lower Portion', 'Upper Portion'],
  Plot: ['Standard', 'Residential Plot', 'Commercial Plot', 'Agricultural Land', 'Industrial Land'],
  Commercial: ['Standard', 'Shop', 'Office', 'Warehouse', 'Factory', 'Building'],
  Requirement: [],
}

const AREA_UNITS = ['Sq. Ft.', 'Sq. Yd.', 'Kanal']
const PURPOSE_TABS = ['Buy', 'Rent', 'All']

export const formatPriceRangeLabel = (val) => {
  if (!val || val === '0' || val === 0) return '0'
  const num = Number(val)
  if (num >= 10000000) return `${(num / 10000000).toFixed(1).replace(/\.0$/, '')} Cr`
  if (num >= 100000) return `${(num / 100000).toFixed(0)} Lac`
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

const PURPOSE_SPRING = { type: 'spring', stiffness: 460, damping: 28, mass: 0.55 }

const FIELD =
  '!h-11 min-h-[2.75rem] max-h-[2.75rem] w-full box-border rounded-md border border-slate-200 bg-white px-3 py-0 text-sm leading-none text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-600 dark:bg-zinc-950 dark:text-slate-100'

const DROP_BTN =
  '!h-11 min-h-[2.75rem] max-h-[2.75rem] box-border rounded-md border-slate-200 bg-white py-0 dark:border-slate-600 dark:bg-zinc-950'

const withSearchDefaults = (filters) => ({
  ...filters,
  status: filters?.status || 'ALL',
  sortBy: filters?.sortBy || 'Newest First',
})

const PropertyFilters = ({
  filters,
  setFilters,
  onSearch,
  onAdvancedChange,
  variant = 'hero',
  compactHero = false,
  onClearResults,
}) => {
  const isResults = variant === 'results'

  const set = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }))
  const setMany = (values) => setFilters((prev) => ({ ...prev, ...values }))
  const reset = () => setFilters({ ...DEFAULT_FILTERS })

  const subTypes = PROPERTY_TYPES[filters.propertyType] || []
  const showSubType = filters.propertyType !== 'All' && subTypes.length > 0

  useEffect(() => {
    onAdvancedChange?.(false)
  }, [onAdvancedChange])

  const handleSearch = () => onSearch?.(withSearchDefaults(filters))

  const searchCard = (
    <div className="overflow-visible rounded-2xl border border-white/40 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-zinc-950 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="relative inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-600 dark:bg-zinc-900">
          <LayoutGroup id={isResults ? 'purpose-tabs-results' : 'purpose-tabs'}>
            {PURPOSE_TABS.map((tab) => {
              const active = filters.purpose === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => set('purpose', tab)}
                  className="relative z-10 min-w-[4.25rem] rounded-full px-4 py-1.5 text-sm font-semibold"
                >
                  {active && (
                    <motion.span
                      layoutId={isResults ? 'purpose-pill-results' : 'purpose-pill'}
                      className="absolute inset-0 rounded-full bg-emerald-600 shadow-sm"
                      transition={PURPOSE_SPRING}
                    />
                  )}
                  <span className={`relative z-10 ${active ? 'text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                    {tab}
                  </span>
                </button>
              )
            })}
          </LayoutGroup>
        </div>
        {!isResults && (
          <InfoTooltip content="Smart search parses Pakistani prices (Lac & Crore), locations, and listing types from WhatsApp messages." />
        )}
      </div>

      {/* 12-col: City|Location|Type|Search on top; Price|Unit|Min|Max below — City↔Price, Search↔Max align */}
      <div className="grid grid-cols-2 items-center gap-2.5 sm:grid-cols-4 lg:grid-cols-12">
        <div className="col-span-1 lg:col-span-3">
          <CustomDropdown
            value={filters.city === 'All Cities' ? '' : filters.city}
            options={CITIES}
            placeholder="City"
            onChange={(v) => set('city', v)}
            buttonClassName={DROP_BTN}
          />
        </div>
        <div className={`col-span-1 sm:col-span-2 ${showSubType ? 'lg:col-span-3' : 'lg:col-span-4'}`}>
          <LocationSuggestInput
            value={filters.location}
            onChange={(v) => set('location', v)}
            onSubmit={handleSearch}
            filters={withSearchDefaults(filters)}
            placeholder="Search by Location"
            inputClassName={`${FIELD} pl-9 pr-9`}
          />
        </div>
        <div className="col-span-1 lg:col-span-3">
          <CustomDropdown
            value={filters.propertyType === 'All' ? '' : filters.propertyType}
            options={Object.keys(PROPERTY_TYPES)}
            placeholder="Property Type"
            onChange={(v) => setMany({ propertyType: v || 'All', propertySubType: '' })}
            buttonClassName={DROP_BTN}
          />
        </div>
        {showSubType && (
          <div className="col-span-1 lg:col-span-1">
            <CustomDropdown
              value={filters.propertySubType || ''}
              options={['Any', ...subTypes]}
              placeholder="Sub Type"
              onChange={(v) => set('propertySubType', !v || v === 'Any' ? '' : v)}
              buttonClassName={DROP_BTN}
            />
          </div>
        )}
        <div className="col-span-2 sm:col-span-1 lg:col-span-2">
          <button
            type="button"
            onClick={handleSearch}
            className="flex !h-11 min-h-[2.75rem] max-h-[2.75rem] w-full box-border items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-2 py-0 text-sm font-bold leading-none text-white shadow-sm transition hover:bg-emerald-500 active:scale-[0.99]"
          >
            <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" />
            </svg>
            Search
          </button>
        </div>

        <div className="col-span-2 sm:col-span-1 lg:col-span-3">
          <PriceRangeDropdown
            priceMin={filters.priceMin}
            priceMax={filters.priceMax}
            onChange={({ priceMin, priceMax }) => setMany({ priceMin, priceMax })}
            hideLabel
            placeholder="Price (PKR)"
            buttonClassName={DROP_BTN}
          />
        </div>
        <div className="col-span-1 lg:col-span-3">
          <CustomDropdown
            value={!filters.areaUnit || filters.areaUnit === 'Sq. Ft.' ? '' : filters.areaUnit}
            options={AREA_UNITS}
            placeholder="Area Unit"
            onChange={(v) => set('areaUnit', v || 'Sq. Ft.')}
            buttonClassName={DROP_BTN}
          />
        </div>
        <div className="col-span-1 lg:col-span-3">
          <input
            type="number"
            min="0"
            step="any"
            value={filters.areaMin}
            onChange={(e) => set('areaMin', e.target.value)}
            placeholder="Area Min"
            className={FIELD}
          />
        </div>
        <div className="col-span-2 sm:col-span-1 lg:col-span-3">
          <input
            type="number"
            min="0"
            step="any"
            value={filters.areaMax}
            onChange={(e) => set('areaMax', e.target.value)}
            placeholder="Area Max"
            className={FIELD}
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <button type="button" onClick={reset} className="text-xs font-semibold text-rose-500 hover:text-rose-600">
          Clear All Filters
        </button>
        {typeof onClearResults === 'function' && (
          <button
            type="button"
            onClick={onClearResults}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          >
            Clear results
          </button>
        )}
      </div>
    </div>
  )

  if (isResults) {
    return <div className="w-full">{searchCard}</div>
  }

  if (compactHero) {
    return (
      <div className="z-30 w-full shrink-0 border-b border-slate-200/80 bg-ps-page dark:border-slate-700 dark:bg-black">
        <div className="mx-auto w-full max-w-5xl px-3 py-2.5 sm:px-5 sm:py-3">
          <div className="w-full">{searchCard}</div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-lg:flex max-lg:h-full max-lg:min-h-0 max-lg:flex-col">
      <div className="search-hero-bg" aria-hidden="true" />
      <div className="search-hero-overlay" aria-hidden="true" />
      <div className="search-hero max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col">
        <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center px-4 pb-12 pt-10 sm:px-6 sm:pt-14 max-lg:h-full max-lg:min-h-0 max-lg:justify-center max-lg:pb-3 max-lg:pt-1">
          <h2 className="mb-5 text-center text-xl font-bold text-white sm:mb-6 sm:text-2xl max-lg:mb-3 max-lg:text-base max-lg:leading-snug">
            Find Property Listings from Your WhatsApp Groups
          </h2>
          <div className="w-full">{searchCard}</div>
        </div>
      </div>
    </div>
  )
}

export default PropertyFilters
