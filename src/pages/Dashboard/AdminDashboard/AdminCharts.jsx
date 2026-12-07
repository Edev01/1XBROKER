import { Bars, DataTable, EmptyGraph, Legend } from '../../../features/dashboard/chartParts'
import { counted, n, SERIES } from '../../../features/dashboard/chartTheme'
import LandPlan from '../../../features/dashboard/LandPlan'
import { Panel } from '../../../features/dashboard/Panel'
import Skyline from '../../../features/dashboard/Skyline'

const total = (rows) => rows?.reduce((sum, r) => sum + r.hits, 0)
const TALL = 'h-72 lg:h-auto lg:min-h-72 lg:flex-1'

/** AI requests over time, as the large graph of the dashboard. */
export const RequestsArea = ({ rows, description }) => (
  <Panel title="AI requests" order={1} className="flex h-full flex-col" description={description}>
    {total(rows) ? (
      <>
        <Skyline
          height={TALL} replay={rows.length} colors={SERIES}
          rows={rows.map((r) => ({ key: r.full, label: r.name, title: r.full, values: [r.hits], lines: [{ text: counted(r.hits, ['request', 'requests']) }] }))}
        />
        <DataTable caption="AI requests per day" head={['Day', 'Requests']} rows={rows.map((r) => [r.full, r.hits])} />
      </>
    ) : <EmptyGraph height={TALL}>{rows ? 'No requests in these days' : 'The server sent no daily figures'}</EmptyGraph>}
  </Panel>
)

/** Successful and failed AI requests, per day or month. */
export const RequestsGraph = ({ rows, description, order }) => (
  <Panel
    title="Successful and failed requests"
    order={order}
    description={<><span className="mb-2 block">{description}. Failed ones are below the waterline.</span>{total(rows) ? <Legend items={[['Successful', SERIES[0]], ['Failed', SERIES[1]]]} /> : null}</>}
  >
    {total(rows) ? (
      <>
        <Skyline
          below height="h-64" replay={rows.length} colors={SERIES}
          rows={rows.map((r) => ({ key: r.full, label: r.name, title: r.full, values: [r.ok, r.failed], lines: [{ text: `${n(r.ok)} successful`, color: SERIES[0] }, { text: `${n(r.failed)} failed`, color: SERIES[1] }] }))}
        />
        <DataTable caption="Successful and failed AI requests" head={['Period', 'Successful', 'Failed']} rows={rows.map((r) => [r.full, r.ok, r.failed])} />
      </>
    ) : <EmptyGraph>No requests in these dates</EmptyGraph>}
  </Panel>
)

/** Who pays, which agents bring in the most, and how far their messages get. */
export const AgentPanels = ({ plans, topAgents, pipeline }) => (
  <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
    <Panel title="Subscriptions" order={5} description="Your agents' billing status as 100 houses">
      <LandPlan parts={plans} unit={['agent', 'agents']} emptyText="No agents yet" />
    </Panel>
    <Panel title="Most active agents" order={6} description="Messages saved, all time">
      <Bars rows={topAgents} unit={['message', 'messages']} emptyText="No messages saved yet" />
    </Panel>
    <Panel title="From message to listing" order={7} description="All agents, all time">
      <Bars rows={pipeline} unit={['item', 'items']} emptyText="No messages saved yet" />
    </Panel>
  </div>
)
