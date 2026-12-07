import LandPlan from './LandPlan'
import { Panel } from './Panel'
import PriceStreet from './PriceStreet'
import SkyDial from './SkyDial'
import Skyline from './Skyline'
import { DataTable, EmptyGraph, Legend } from './chartParts'
import { counted, n, SERIES } from './chartTheme'
import { dayLabel } from './feedStats'
import { TYPE_NAMES } from './townStats'

const LISTINGS = ['listing', 'listings']
/** Where each price range begins, short enough to stand under a house. */
const PRICE_SHORT = ['0', '50 Lac', '1 Cr', '2 Cr', '5 Cr', '10 Cr']
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const TALL = 'h-72 lg:h-auto lg:min-h-72 lg:flex-1'

/** One day is shown hour by hour, anything longer day by day. `read` picks the values and the words of one row. */
const timeline = ({ series, hours, hoursSoFar, today }, hourly, read) => (hourly ? hours : series).map((d) => ({
  key: hourly ? d.hour : d.day,
  label: hourly ? hourLabel(d.hour) : dayLabel(d.day),
  title: hourly
    ? `${hourLabel(d.hour)} to ${hourLabel((d.hour + 1) % 24)}`
    : `${dayLabel(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}${d.day === today ? ', so far' : ''}`,
  ...(hourly && d.hour >= hoursSoFar ? { values: null } : read(d)),
}))

export const ActivityPanel = ({ market, hourly, period, emptyText }) => {
  const { total } = market
  const rows = timeline(market, hourly, (d) => ({
    values: d.types,
    lines: [{ text: counted(d.count, LISTINGS) }, ...TYPE_NAMES.map((name, slot) => ({ slot, text: `${name}: ${n(d.types[slot])}`, color: SERIES[slot] })).filter(({ slot }) => d.types[slot])],
  }))
  const present = TYPE_NAMES.map((name, slot) => [name, SERIES[slot]]).filter((_, slot) => market.series.some((d) => d.types[slot]))
  return (
    <Panel
      title="Listings activity" order={1} className="flex h-full flex-col"
      description={(
        <>
          <span className="mb-2 block">Every tower is {hourly ? 'an hour' : 'a day'}. {n(total)} new listing{total === 1 ? '' : 's'} {period}.</span>
          {total ? <Legend items={present} /> : null}
        </>
      )}
    >
      {total ? (
        <>
          <Skyline rows={rows} colors={SERIES} every={hourly ? 6 : undefined} height={TALL} replay={`${hourly}-${rows.length}`} />
          <DataTable caption={`New listings per ${hourly ? 'hour' : 'day'}`} head={[hourly ? 'Hour' : 'Day', 'New listings', ...TYPE_NAMES]} rows={rows.filter((r) => r.values).map((r) => [r.title, r.values.reduce((sum, v) => sum + v, 0), ...r.values])} />
        </>
      ) : <EmptyGraph height={TALL}>{emptyText}</EmptyGraph>}
    </Panel>
  )
}

export const PurposePanel = ({ market, hourly, emptyText }) => {
  const rows = timeline(market, hourly, (d) => ({ values: [d.sale, d.rent], lines: [{ text: `${n(d.sale)} for sale`, color: SERIES[0] }, { text: `${n(d.rent)} for rent`, color: SERIES[1] }] }))
  const purposes = market.series.reduce((sum, d) => sum + d.sale + d.rent, 0)
  return (
    <Panel
      title="For sale and for rent" order={7}
      description={purposes ? <><span className="mb-2 block">Sales stand above the waterline, rentals below it.</span><Legend items={[['For sale', SERIES[0]], ['For rent', SERIES[1]]]} /></> : 'New listings'}
    >
      {purposes ? (
        <>
          <Skyline below rows={rows} colors={SERIES} every={hourly ? 6 : undefined} height="h-80" replay={`${hourly}-${rows.length}`} />
          <DataTable caption={`Listings for sale and for rent per ${hourly ? 'hour' : 'day'}`} head={[hourly ? 'Hour' : 'Day', 'For sale', 'For rent']} rows={rows.filter((r) => r.values).map((r) => [r.title, ...r.values])} />
        </>
      ) : <EmptyGraph>{emptyText}</EmptyGraph>}
    </Panel>
  )
}

/** What was posted, when in the day, and at what price. */
export const MixPanels = ({ market, emptyText }) => {
  const { total, types, prices, hours } = market
  const priced = prices.reduce((sum, p) => sum + p.count, 0)
  const peak = hours.reduce((best, h) => (h.count > best.count ? h : best), hours[0])
  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
      <Panel title="Property types" order={6} description="Your new listings as 100 lots of land">
        <LandPlan kinds parts={types} unit={LISTINGS} emptyText={emptyText} />
      </Panel>

      <Panel title="Busiest hours" order={7} description={total ? `Most listings arrive around ${hourLabel(peak.hour)}. The dot is the time now.` : 'When listings arrive'}>
        {total ? (
          <>
            <SkyDial hours={hours} peak={peak} label={hourLabel} />
            <DataTable caption="Listings by hour of the day" head={['Hour', 'Listings']} rows={hours.map((h) => [hourLabel(h.hour), h.count])} />
          </>
        ) : <EmptyGraph>{emptyText}</EmptyGraph>}
      </Panel>

      <Panel title="Sale price ranges" order={8} description={priced ? `${n(priced)} sale listing${priced === 1 ? '' : 's'}. Each label is where a range starts.` : 'Sale listings with a price'}>
        {priced ? (
          <>
            <PriceStreet rows={prices.map((p, i) => ({ ...p, short: PRICE_SHORT[i] }))} unit={LISTINGS} />
            <DataTable caption="Sale listings by price" head={['Price', 'Listings']} rows={prices.map((p) => [p.name, p.count])} />
          </>
        ) : <EmptyGraph>{emptyText}</EmptyGraph>}
      </Panel>
    </div>
  )
}
