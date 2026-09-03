import { useEffect, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { propertyApi, PROPERTY_STATUS_ENUM } from '../../api'
import CustomDropdown from '../ui/CustomDropdown'
import PriceRangeDropdown from '../ui/PriceRangeDropdown'
import InfoTooltip from '../ui/InfoTooltip'

const CITIES = ['All Cities', 'Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot']

const PROPERTY_TYPES = {
  All: [],
  House: ['Standard', 'Single Storey', 'Double Storey', 'Triple Storey', 'Bungalow', 'Villa', 'Farm House'],
  Flat: ['Standard', 'Studio', '1 Bed', '2 Bed', '3 Bed', 'Penthouse', 'Lower Portion', 'Upper Portion'],
  Plot: ['Standard', 'Residential Plot', 'Commercial Plot', 'Agricultural Land', 'Industrial Land'],
  Commercial: ['Standard', 'Shop', 'Office', 'Warehouse', 'Factory', 'Building'],
}

const AREA_UNITS = ['All', 'Marla', 'Kanal', 'Sq. Ft.', 'Sq. Yd.']
const FALLBACK_STATUSES = [...PROPERTY_STATUS_ENUM]
const PURPOSE_TABS = ['Buy', 'Rent', 'All']

export const formatPriceRangeLabel = (val) => {
  if (!val || val === '0' || val === 0) return '0'
  const num = Number(val)
  if (num >= 10000000) return `${(num / 10000000).toFixed(1).replace(/\.0$/, '')} Cr`
  if (num >= 100000) return `${(num / 100000).toFixed(0)} Lac`
  return num.toLocaleString()
}

export const DEFAULT_FILTERS = {
  purpose: 'All', city: 'All Cities', status: 'AVAILABLE', location: '', propertyType: 'All', propertySubType: '',
  priceMin: '', priceMax: '', areaMin: '', areaMax: '', areaUnit: 'All', sortBy: 'Newest First',
}

const formatStatus = (status) => (
  String(status).toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
)

const PURPOSE_SPRING = { type: 'spring', stiffness: 460, damping: 28, mass: 0.55 }

const PropertyFilters = ({ filters, setFilters, onSearch, onAdvancedChange }) => {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [statusOptions, setStatusOptions] = useState(FALLBACK_STATUSES)
  const [statusesLoading, setStatusesLoading] = useState(true)

  const set = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }))
  const setMany = (values) => setFilters((prev) => ({ ...prev, ...values }))
  const reset = () => setFilters({ ...DEFAULT_FILTERS })

  const subTypes = PROPERTY_TYPES[filters.propertyType] || []
  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => value !== DEFAULT_FILTERS[key] && value !== '' && value !== false
  ).length

  const toggleAdvanced = () => {
    setAdvancedOpen((prev) => !prev)
  }

  useEffect(() => {
    onAdvancedChange?.(advancedOpen)
  }, [advancedOpen, onAdvancedChange])

  useEffect(() => {
    let active = true
    propertyApi.getStatuses()
      .then((response) => {
        const statuses = response?.data?.statuses || response?.statuses
        if (active && Array.isArray(statuses) && statuses.length > 0) {
          setStatusOptions([...new Set(statuses.map((s) => String(s).trim().toUpperCase()).filter(Boolean))])
        }
      })
      .catch(() => {})
      .finally(() => { if (active) setStatusesLoading(false) })
    return () => { active = false }
  }, [])

  const handleSearch = () => onSearch?.(filters)

  const compactMobile = !advancedOpen
  const fieldGap = compactMobile ? 'gap-1.5 max-lg:gap-1.5' : 'gap-2'
  const inputHeight = compactMobile ? 'h-10 max-lg:h-10 sm:h-11' : 'h-11'

  const searchCard = (
    <div className={`overflow-visible rounded-xl bg-ps-surface shadow-xl dark:bg-slate-800 ${compactMobile ? 'p-3 sm:p-5' : 'p-4 sm:p-5'}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 ${compactMobile ? 'mb-2.5 sm:mb-4' : 'mb-4'}`}>
        <div className="relative inline-flex rounded-full border border-slate-200 bg-slate-50 p-1 dark:border-slate-600 dark:bg-slate-900/50">
          <LayoutGroup id="purpose-tabs">
            {PURPOSE_TABS.map((tab) => {
              const active = filters.purpose === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => set('purpose', tab)}
                  className={`relative z-10 min-w-[4.5rem] rounded-full px-4 text-sm font-semibold ${compactMobile ? 'py-1 sm:py-1.5' : 'py-1.5'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="purpose-pill"
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 shadow-md shadow-emerald-500/25"
                      transition={PURPOSE_SPRING}
                    />
                  )}
                  <span className={`relative z-10 transition-colors duration-200 ${active ? 'text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                    {tab}
                  </span>
                </button>
              )
            })}
          </LayoutGroup>
        </div>
        <InfoTooltip content="Smart search automatically parses Pakistani property prices (Lac & Crore), detects locations, and categorizes listings from WhatsApp messages." />
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 lg:gap-2 ${fieldGap}`}>
        <div className="lg:col-span-2">
          <CustomDropdown label="City" value={filters.city} options={CITIES} onChange={(v) => set('city', v)} />
        </div>
        <div className="lg:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Location</label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>
            </span>
            <input
              type="text"
              value={filters.location}
              onChange={(e) => set('location', e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Scheme 33, DHA Phase 6..."
              className={`${inputHeight} w-full rounded-lg border border-ps bg-ps-surface py-2 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100`}
            />
          </div>
        </div>
        <div className="lg:col-span-2">
          <CustomDropdown
            label="Status"
            value={filters.status || 'AVAILABLE'}
            options={statusOptions}
            onChange={(v) => set('status', v)}
            formatOption={formatStatus}
            disabled={statusesLoading}
          />
        </div>
        <div className="lg:col-span-2">
          <CustomDropdown
            label="Property Type"
            value={filters.propertyType}
            options={Object.keys(PROPERTY_TYPES)}
            onChange={(v) => setMany({ propertyType: v, propertySubType: '' })}
          />
        </div>
        <div className="lg:col-span-3 flex items-end">
          <button
            type="button"
            onClick={handleSearch}
            className={`flex ${inputHeight} w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-white shadow-md transition hover:from-emerald-600 hover:to-teal-600 active:scale-[0.99]`}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>
            Search
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={toggleAdvanced}
        className={`flex w-full items-center justify-between rounded-lg px-1 text-xs font-semibold text-slate-600 transition hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 ${compactMobile ? 'mt-2 py-1' : 'mt-3 py-1.5'}`}
      >
        <span>Advanced Search {activeFilterCount > 0 && `(${activeFilterCount})`}</span>
        <motion.svg
          animate={{ rotate: advancedOpen ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </motion.svg>
      </button>

      <AnimatePresence initial={false}>
        {advancedOpen && (
          <motion.div
            key="advanced-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.85 }}
          >
            <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-700">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <PriceRangeDropdown
                  priceMin={filters.priceMin}
                  priceMax={filters.priceMax}
                  onChange={({ priceMin, priceMax }) => setMany({ priceMin, priceMax })}
                />
                <CustomDropdown
                  label="Sub Type"
                  value={filters.propertySubType || 'Any'}
                  options={['Any', ...subTypes]}
                  onChange={(v) => set('propertySubType', v === 'Any' ? '' : v)}
                />
                <CustomDropdown label="Area Unit" value={filters.areaUnit || 'All'} options={AREA_UNITS} onChange={(v) => set('areaUnit', v)} />
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Area Range</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min="0" value={filters.areaMin} onChange={(e) => set('areaMin', e.target.value)} placeholder="Min" className="h-11 w-full rounded-lg border border-ps bg-ps-surface px-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
                    <input type="number" min="0" value={filters.areaMax} onChange={(e) => set('areaMax', e.target.value)} placeholder="Max" className="h-11 w-full rounded-lg border border-ps bg-ps-surface px-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
                  </div>
                </div>
              </div>
              <div className="flex items-center pt-1">
                <button type="button" onClick={reset} className="text-xs font-semibold text-rose-500 hover:text-rose-600">Clear All Filters</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <div className={advancedOpen ? undefined : 'max-lg:flex max-lg:h-full max-lg:min-h-0 max-lg:flex-col'}>
      <div className="search-hero-bg" aria-hidden="true" />
      <div className="search-hero-overlay" aria-hidden="true" />
      <div className={`search-hero${advancedOpen ? ' search-hero--grow' : ' max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col'}`}>
        <div
          className={`relative mx-auto flex w-full max-w-5xl flex-col items-center px-4 sm:px-6 ${
            advancedOpen
              ? 'pb-12 pt-6 sm:pt-14'
              : 'pb-12 pt-10 sm:pt-14 max-lg:h-full max-lg:min-h-0 max-lg:justify-center max-lg:pb-3 max-lg:pt-1'
          }`}
        >
          <h2
            className={`text-center font-bold text-white sm:text-2xl ${
              advancedOpen
                ? 'mb-6 text-xl'
                : 'mb-6 text-xl max-lg:mb-3 max-lg:text-base max-lg:leading-snug'
            }`}
          >
            Find Property Listings from Your WhatsApp Groups
          </h2>
          <div className="w-full">{searchCard}</div>
        </div>
      </div>
    </div>
  )
}

export default PropertyFilters
