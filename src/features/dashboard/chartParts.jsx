import { useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { cn } from '../../lib/cn'
import { n } from './chartTheme'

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
export const EmptyGraph = ({ height = 'h-64', children }) => (
  <div className={`${height} chart-empty flex items-center justify-center rounded-md border border-line px-6 text-center text-sm text-muted`}>
    <span className="rounded-md bg-surface px-3 py-1.5">{children}</span>
  </div>
)

/**
 * Room for a drawn graph. It starts when it scrolls into view, and only once.
 * `children` gets the size in pixels, so text and lines are never stretched.
 */
export const Canvas = ({ height = 'h-64', className, children, ...props }) => {
  const ref = useRef(null)
  const seen = useInView(ref, { once: true, amount: 0.25 })
  const [size, setSize] = useState(null)
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setSize({ width: Math.round(contentRect.width), height: Math.round(contentRect.height) }))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return (
    // The drawing is taken out of the flow, so it can shrink again with its panel
    <div ref={ref} className={cn('graph relative', seen && 'graph-on', height, className)} aria-hidden="true" {...props}>
      {size?.width ? <div className="absolute inset-0">{children(size)}</div> : null}
    </div>
  )
}

/** Note over a graph, kept inside its edges. */
export const Bubble = ({ x, y, width, lines, title }) => {
  const side = x < 80 ? 'translateX(-20px)' : x > width - 80 ? 'translateX(calc(-100% + 20px))' : 'translateX(-50%)'
  return (
    <div className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-steel px-3 py-2 text-xs text-white shadow-lg" style={{ left: x, top: y, transform: side }}>
      {lines.map(({ text, color }) => (
        <p key={text} className="flex items-center gap-2 text-sm font-medium tabular-nums">{color ? <span className="size-2 rounded-full" style={{ background: color }} /> : null}{text}</p>
      ))}
      <p>{title}</p>
    </div>
  )
}

export const Legend = ({ items }) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
    {items.map(([label, color]) => (
      <li key={label} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: color }} aria-hidden="true" />{label}</li>
    ))}
  </ul>
)

/** One bar per row: { name, count }. */
export const Bars = ({ rows, unit, emptyText }) => {
  const top = Math.max(...rows.map((r) => r.count), 0)
  if (!top) return <EmptyGraph>{emptyText}</EmptyGraph>
  return (
    <ul className="space-y-4">
      {rows.map((r, i) => (
        <li key={`${r.name}-${i}`} className="text-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate" title={r.name}>{r.name}</span>
            <span className="font-semibold tabular-nums">{n(r.count)}<span className="sr-only"> {unit[r.count === 1 ? 0 : 1]}</span></span>
          </span>
          <span className="mt-1.5 block h-3.5 rounded-[3px] bg-sunken" aria-hidden="true">
            <span className="bar-windows grow-bar block h-full rounded-[3px]" style={{ width: `${(r.count / top) * 100}%`, animationDelay: `${i * 70}ms` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}
