import { Building2, House, LandPlot, Store } from 'lucide-react'

/** Building (`kind`), icon and colour of each kind of property. The colours match the dashboard's "Property types" graph. */
export const TYPE_LOOKS = {
  House: { kind: 0, icon: House, tone: 'var(--color-series-1)' },
  Plot: { kind: 1, icon: LandPlot, tone: 'var(--color-series-2)' },
  Flat: { kind: 2, icon: Building2, tone: 'var(--color-series-3)' },
  Commercial: { kind: 3, icon: Store, tone: 'var(--color-series-4)' },
}

const PATTERNS = [
  [/plot|land|file/i, 'Plot'],
  [/flat|apartment|portion|penthouse|studio/i, 'Flat'],
  [/commercial|shop|office|warehouse|factory|building|plaza/i, 'Commercial'],
]

export const lookOf = ({ type, subType }) => (
  TYPE_LOOKS[PATTERNS.find(([pattern]) => pattern.test(`${type} ${subType || ''}`))?.[1] || 'House']
)
