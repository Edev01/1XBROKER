import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import LocationSuggestInput from '../../components/ui/LocationSuggestInput'
import { HERO_BAR, HERO_BUTTON, HERO_FIELD, RotatingHint } from './Hero'

const ANY_PLACE = ['Search by area, society or phase']
const CHIPS = [
  { label: 'Houses', filters: { propertyType: 'House' } },
  { label: 'Plots', filters: { propertyType: 'Plot' } },
  { label: 'Flats', filters: { propertyType: 'Flat' } },
  { label: 'Commercial', filters: { propertyType: 'Commercial' } },
  { label: 'For rent', filters: { purpose: 'Rent' } },
]

/**
 * `areas` are the busiest ones in the agent's own listings. They take turns as examples in the empty field.
 * `onType` hears every change, so the page can react before the search is run.
 */
const HeroSearch = ({ areas, onType }) => {
  const navigate = useNavigate()
  const [location, setLocation] = useState('')
  const [focused, setFocused] = useState(false)
  const change = (value) => {
    setLocation(value)
    onType?.(value)
  }
  const run = (filters) => navigate('/search', { state: { filters: { location: location.trim(), ...filters } } })
  return (
    <div role="search">
      <div className={HERO_BAR}>
        <div className="relative min-w-0 flex-1" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
          <LocationSuggestInput
            value={location}
            onChange={change}
            onSubmit={() => run()}
            onPick={(place) => run({ location: place })}
            label="Search by area, society or phase"
            placeholder=""
            inputClassName={HERO_FIELD}
          />
          {location ? null : <RotatingHint examples={areas?.length ? areas.map((a) => [a.name, a.city].filter(Boolean).join(', ')) : ANY_PLACE} paused={focused} />}
        </div>
        <button type="button" onClick={() => run()} className={HERO_BUTTON}>Search</button>
      </div>
      <ul aria-label="Quick searches" className="mt-4 flex flex-wrap justify-center gap-2">
        {CHIPS.map(({ label, filters }) => (
          <li key={label}>
            <button type="button" onClick={() => run(filters)} className="h-10 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition duration-150 hover:-translate-y-0.5 hover:border-accent-deep active:scale-[0.98]">{label}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default HeroSearch
