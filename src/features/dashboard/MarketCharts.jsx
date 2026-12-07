import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import HourClock from './HourClock'
import { Panel } from './Panel'
import { Bars, DataTable, Donut, Legend, Plot, Tip } from './chartParts'
import { AXIS, countAxis, HOVER, n, SERIES, useChartMotion } from './chartTheme'
import { dayLabel } from './feedStats'

const listings = (value) => `${n(value)} listing${value === 1 ? '' : 's'}`
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`

/** One day is shown hour by hour, anything longer day by day. */
const timeline = ({ series, hours, hoursSoFar, today }, hourly) => ({
  rows: hourly ? hours.map((h) => (h.hour < hoursSoFar ? h : { hour: h.hour, count: null, sale: null, rent: null })) : series,
  axis: hourly
    ? { dataKey: 'hour', tickFormatter: hourLabel, ticks: [0, 6, 12, 18], interval: 0, tickMargin: 10, ...AXIS }
    : { dataKey: 'day', tickFormatter: (d) => dayLabel(d), minTickGap: 28, tickMargin: 10, ...AXIS },
  nameOf: (d) => (hourly
    ? `${hourLabel(d.hour)} to ${hourLabel((d.hour + 1) % 24)}`
    : `${dayLabel(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}${d.day === today ? ', so far' : ''}`),
})

export const ActivityPanel = ({ market, hourly, period, emptyText }) => {
  const motion = useChartMotion()
  const { total } = market
  const { rows, axis, nameOf } = timeline(market, hourly)
  return (
    <Panel title="Listings activity" order={1} className="flex h-full flex-col" description={`How many properties were posted each ${hourly ? 'hour' : 'day'}. ${n(total)} new listing${total === 1 ? '' : 's'} ${period}.`}>
      <Plot height="h-72 lg:min-h-72 lg:flex-1" empty={total ? '' : emptyText}>
        <AreaChart data={rows} margin={{ top: 8, right: 22, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <defs>
            <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-series-1)" stopOpacity={0.42} />
              <stop offset="100%" stopColor="var(--color-series-1)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis {...axis} />
          <YAxis {...countAxis} />
          <Tooltip content={<Tip describe={(d) => ({ title: nameOf(d), lines: [listings(d.count)] })} />} cursor={{ stroke: 'var(--color-line-strong)' }} isAnimationActive={false} />
          <Area
            key={`${hourly}-${rows.length}`}
            type="monotone"
            dataKey="count"
            stroke="var(--color-series-1)"
            strokeWidth={2.5}
            dot={rows.length === 1 ? { r: 5, fill: 'var(--color-series-1)' } : false}
            fill="url(#activity-fill)"
            activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2, fill: 'var(--color-series-1)' }}
            {...motion}
          />
        </AreaChart>
      </Plot>
      {total ? <DataTable caption={`New listings per ${hourly ? 'hour' : 'day'}`} head={[hourly ? 'Hour' : 'Day', 'New listings']} rows={rows.filter((d) => d.count != null).map((d) => [nameOf(d), d.count])} /> : null}
    </Panel>
  )
}

export const PurposePanel = ({ market, hourly, emptyText }) => {
  const motion = useChartMotion()
  const { rows, axis, nameOf } = timeline(market, hourly)
  const purposes = market.series.reduce((sum, d) => sum + d.sale + d.rent, 0)
  return (
    <Panel title="For sale and for rent" order={7} description={purposes ? <Legend items={[['For sale', SERIES[0]], ['For rent', SERIES[1]]]} /> : 'New listings'}>
      <Plot height="h-64" empty={purposes ? '' : emptyText}>
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} accessibilityLayer={false} barCategoryGap="20%">
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis {...axis} />
          <YAxis {...countAxis} />
          <Tooltip content={<Tip describe={(d) => ({ title: nameOf(d), lines: [`${n(d.sale)} for sale`, `${n(d.rent)} for rent`] })} />} cursor={HOVER} isAnimationActive={false} />
          <Bar dataKey="sale" stackId="purpose" fill={SERIES[0]} maxBarSize={24} {...motion} />
          <Bar dataKey="rent" stackId="purpose" fill={SERIES[1]} maxBarSize={24} radius={[4, 4, 0, 0]} {...motion} />
        </BarChart>
      </Plot>
      {purposes ? <DataTable caption={`Listings for sale and for rent per ${hourly ? 'hour' : 'day'}`} head={[hourly ? 'Hour' : 'Day', 'For sale', 'For rent']} rows={rows.filter((d) => d.count != null).map((d) => [nameOf(d), d.sale, d.rent])} /> : null}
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
      <Panel title="Property types" order={6} description="Share of new listings">
        <Donut parts={types} unit={['listing', 'listings']} emptyText={emptyText} />
      </Panel>

      <Panel title="Busiest hours" order={7} description={total ? `Most listings arrive around ${hourLabel(peak.hour)}` : 'When listings arrive'}>
        {total ? <HourClock hours={hours} peak={peak} label={hourLabel} /> : <Plot empty={emptyText} />}
        {total ? <DataTable caption="Listings by hour of the day" head={['Hour', 'Listings']} rows={hours.map((h) => [hourLabel(h.hour), h.count])} /> : null}
      </Panel>

      <Panel title="Sale price ranges" order={8} description={priced ? `${n(priced)} sale listings with a price` : 'Sale listings with a price'}>
        <Bars rows={prices} unit={['listing', 'listings']} caption="Sale listings by price" head="Price" emptyText={emptyText} />
      </Panel>
    </div>
  )
}
