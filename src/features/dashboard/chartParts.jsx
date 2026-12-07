import { Bar, BarChart, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AXIS, HOVER, n, SERIES, useChartMotion } from './chartTheme'

/** `describe` turns the hovered row into { title, lines }. */
export const Tip = ({ active, payload, describe }) => {
  if (!active || !payload?.length) return null
  const { title, lines } = describe(payload[0].payload)
  return (
    <div className="rounded-md bg-steel px-3 py-2 text-xs text-white shadow-lg">
      {lines.map((line) => <p key={line} className="text-sm font-medium tabular-nums">{line}</p>)}
      <p>{title}</p>
    </div>
  )
}

/** The same figures for screen readers. */
export const DataTable = ({ caption, head, rows }) => (
  <div className="sr-only">
    <table>
      <caption>{caption}</caption>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(([name, ...values]) => <tr key={name}><th scope="row">{name}</th>{values.map((v, i) => <td key={head[i + 1]}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>
)

/** Keeps the graph's place when there is nothing to draw, and says why. */
export const Plot = ({ height = 'h-64', empty, children }) => (
  <div className={`${height} relative`} aria-hidden={empty ? undefined : 'true'}>
    {empty ? (
      <div className="chart-empty flex h-full items-center justify-center rounded-md border border-line px-6 text-center text-sm text-muted">
        <span className="rounded-md bg-surface px-3 py-1.5">{empty}</span>
      </div>
    ) : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}
  </div>
)

export const Legend = ({ items }) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
    {items.map(([label, color]) => (
      <li key={label} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />{label}</li>
    ))}
  </ul>
)

const counted = (value, [one, many]) => `${n(value)} ${value === 1 ? one : many}`

/** Shares of a whole. Parts: { name, slot, count }, where `slot` fixes the colour. */
export const Donut = ({ parts, unit, emptyText }) => {
  const motion = useChartMotion()
  const total = parts.reduce((sum, p) => sum + p.count, 0)
  return (
    <>
      <div className="relative">
        <Plot height="h-44" empty={total ? '' : emptyText}>
          <PieChart accessibilityLayer={false}>
            <Tooltip content={<Tip describe={(p) => ({ title: p.name, lines: [counted(p.count, unit)] })} />} isAnimationActive={false} wrapperStyle={{ zIndex: 10 }} />
            <Pie data={parts} dataKey="count" nameKey="name" innerRadius="68%" outerRadius="98%" startAngle={90} endAngle={-270} stroke="var(--color-surface)" strokeWidth={3} {...motion}>
              {parts.map((p) => <Cell key={p.name} fill={SERIES[p.slot]} />)}
            </Pie>
          </PieChart>
        </Plot>
        {total ? (
          <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
            <span className="text-2xl font-semibold tracking-tight">{n(total)}</span><span className="text-xs text-muted">{unit[total === 1 ? 0 : 1]}</span>
          </p>
        ) : null}
      </div>
      {total ? (
        <ul className="mt-4 space-y-2 text-sm">
          {parts.map((p) => (
            <li key={p.name} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: SERIES[p.slot] }} aria-hidden="true" />
              <span className="flex-1">{p.name}</span>
              <span className="tabular-nums text-muted">{n(p.count)}</span>
              <span className="w-10 text-right font-medium tabular-nums">{Math.round((p.count / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

const short = (name) => (name.length > 16 ? `${name.slice(0, 15)}…` : name)

/** Sideways bars, one per row: { name, count }. */
export const Bars = ({ rows, unit, caption, head, emptyText }) => {
  const motion = useChartMotion()
  const filled = rows.some((r) => r.count)
  return (
    <>
      <Plot height="h-64" empty={filled ? '' : emptyText}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={122} interval={0} tickFormatter={short} {...AXIS} />
          <Tooltip content={<Tip describe={(r) => ({ title: r.name, lines: [counted(r.count, unit)] })} />} cursor={HOVER} isAnimationActive={false} />
          <Bar dataKey="count" fill={SERIES[0]} maxBarSize={18} radius={[0, 4, 4, 0]} {...motion}>
            <LabelList dataKey="count" position="right" formatter={n} fill="var(--color-ink)" fontSize={13} />
          </Bar>
        </BarChart>
      </Plot>
      {filled ? <DataTable caption={caption} head={[head, unit[1]]} rows={rows.map((r) => [r.name, r.count])} /> : null}
    </>
  )
}
