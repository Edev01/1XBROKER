import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import { Bars, DataTable, Donut, Legend, Plot, Tip } from '../../../features/dashboard/chartParts'
import { AXIS, countAxis, HOVER, n, SERIES, useChartMotion } from '../../../features/dashboard/chartTheme'
import { Panel } from '../../../features/dashboard/Panel'

const requests = (value) => `${n(value)} request${value === 1 ? '' : 's'}`
const nameAxis = { dataKey: 'name', minTickGap: 28, tickMargin: 10, ...AXIS }

/** AI requests over time, as the large graph of the dashboard. */
export const RequestsArea = ({ rows, description }) => {
  const motion = useChartMotion()
  const total = rows?.reduce((sum, r) => sum + r.hits, 0)
  return (
    <Panel title="AI requests" order={1} className="flex h-full flex-col" description={description}>
      <Plot height="h-72 lg:min-h-72 lg:flex-1" empty={!rows ? 'The server sent no daily figures' : total ? '' : 'No requests in these days'}>
        <AreaChart data={rows || []} margin={{ top: 8, right: 22, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <defs>
            <linearGradient id="requests-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-series-1)" stopOpacity={0.42} />
              <stop offset="100%" stopColor="var(--color-series-1)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis {...nameAxis} />
          <YAxis {...countAxis} />
          <Tooltip content={<Tip describe={(r) => ({ title: r.full, lines: [requests(r.hits)] })} />} cursor={{ stroke: 'var(--color-line-strong)' }} isAnimationActive={false} />
          <Area key={rows?.length} type="monotone" dataKey="hits" stroke="var(--color-series-1)" strokeWidth={2.5} dot={false} fill="url(#requests-fill)" activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2, fill: 'var(--color-series-1)' }} {...motion} />
        </AreaChart>
      </Plot>
      {total ? <DataTable caption="AI requests per day" head={['Day', 'Requests']} rows={rows.map((r) => [r.full, r.hits])} /> : null}
    </Panel>
  )
}

/** Successful and failed AI requests, per day or month. */
export const RequestsGraph = ({ rows, description, order }) => {
  const motion = useChartMotion()
  const total = rows.reduce((sum, r) => sum + r.hits, 0)
  return (
    <Panel
      title="Successful and failed requests"
      order={order}
      description={<><span className="mb-2 block">{description}</span>{total ? <Legend items={[['Successful', SERIES[0]], ['Failed', SERIES[1]]]} /> : null}</>}
    >
      <Plot height="h-64" empty={total ? '' : 'No requests in these dates'}>
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} accessibilityLayer={false} barCategoryGap="20%">
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis {...nameAxis} />
          <YAxis {...countAxis} />
          <Tooltip content={<Tip describe={(r) => ({ title: r.full, lines: [`${n(r.ok)} successful`, `${n(r.failed)} failed`] })} />} cursor={HOVER} isAnimationActive={false} />
          <Bar dataKey="ok" stackId="requests" fill={SERIES[0]} maxBarSize={28} {...motion} />
          <Bar dataKey="failed" stackId="requests" fill={SERIES[1]} maxBarSize={28} radius={[4, 4, 0, 0]} {...motion} />
        </BarChart>
      </Plot>
      {total ? <DataTable caption="Successful and failed AI requests" head={['Period', 'Successful', 'Failed']} rows={rows.map((r) => [r.full, r.ok, r.failed])} /> : null}
    </Panel>
  )
}

/** Who pays, which agents bring in the most, and how far their messages get. */
export const AgentPanels = ({ plans, topAgents, pipeline }) => (
  <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
    <Panel title="Subscriptions" order={5} description="Agents by billing status">
      <Donut parts={plans} unit={['agent', 'agents']} emptyText="No agents yet" />
    </Panel>
    <Panel title="Most active agents" order={6} description="Messages saved, all time">
      <Bars rows={topAgents} unit={['message', 'messages']} caption="Messages saved by agent" head="Agent" emptyText="No messages saved yet" />
    </Panel>
    <Panel title="From message to listing" order={7} description="All agents, all time">
      <Bars rows={pipeline} unit={['item', 'items']} caption="Messages saved, read and turned into listings" head="Step" emptyText="No messages saved yet" />
    </Panel>
  </div>
)
