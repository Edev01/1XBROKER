import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPriceRangeLabel } from '../../components/PropertyFilters/PropertyFilters'
import { cn } from '../../lib/cn'
import { formatPrice, placeLabel, postedLabel } from '../../utils/propertyFormat'
import { SERIES, n } from '../dashboard/chartTheme'
import { typeSlot } from '../dashboard/feedStats'
import { isPricedSale } from './blockView'

export const Chapter = ({ index, title, night, className, children }) => (
  <section data-chapter={index} aria-label={title} className={cn('blocks-chapter', night && 'blocks-night')}>
    <div className={cn('blocks-text', className)}>{children}</div>
  </section>
)

/** The same facts as the blocks, in words. Pointing at one leaves only its blocks lit. */
export const FactList = ({ label, items, onPoint, className }) => (
  <ul aria-label={label} className={cn('blocks-facts', className)} onPointerLeave={() => onPoint(null)}>
    {items.map(({ key, name, count, color, filters, test }) => {
      const row = (
        <>
          {color ? <span className="size-3 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden="true" /> : null}
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <span className="font-semibold tabular-nums">{n(count)}</span>
        </>
      )
      return (
        <li key={key} onPointerEnter={() => onPoint(test)} className="border-t border-current/20">
          {filters ? (
            <Link to="/search" state={{ filters }} onFocus={() => onPoint(test)} onBlur={() => onPoint(null)} className="blocks-row">{row}</Link>
          ) : <span className="blocks-row">{row}</span>}
        </li>
      )
    })}
  </ul>
)

const STEPS = 100

/** Set a client's budget and the blocks that cost more fade out. The far right means no limit. */
export const Budget = ({ blocks, onTest }) => {
  const [step, setStep] = useState(STEPS)
  const { low, high } = useMemo(() => {
    const sorted = blocks.map((b) => b.price).sort((a, b) => a - b)
    return { low: sorted[Math.floor(sorted.length * 0.02)], high: sorted[Math.ceil(sorted.length * 0.98) - 1] }
  }, [blocks])
  const exact = low * (high / low) ** (step / STEPS)
  const unit = 10 ** Math.max(5, Math.floor(Math.log10(exact)) - 1)
  const budget = step === STEPS ? Infinity : Math.max(unit, Math.round(exact / unit) * unit)
  const fitting = blocks.filter((b) => b.price <= budget).length
  useEffect(() => { onTest(budget === Infinity ? null : (row) => isPricedSale(row) && row.price <= budget) }, [budget, onTest])
  const text = budget === Infinity ? 'No limit' : `Up to ${formatPriceRangeLabel(budget)}`
  return (
    <div className="mt-5 w-full max-w-sm">
      <label htmlFor="blocks-budget" className="flex justify-between gap-4 text-base"><span>Your client&apos;s budget</span><span className="font-semibold">{text}</span></label>
      <input
        id="blocks-budget" type="range" min="0" max={STEPS} value={step} aria-valuetext={`${text}, ${n(fitting)} listings`}
        onChange={(event) => setStep(Number(event.target.value))} className="blocks-range" style={{ '--done': `${step}%` }}
      />
      <p className="text-base">{n(fitting)} of {n(blocks.length)} priced listings fit</p>
      <Link to="/search" state={{ filters: { purpose: 'Buy', ...(budget === Infinity ? {} : { priceMax: String(budget) }) } }} className="blocks-button mt-4">
        {budget === Infinity ? 'See listings for sale' : `Search up to ${formatPriceRangeLabel(budget)}`}
      </Link>
    </div>
  )
}

/** The listing's own block floats in the empty space above the card. */
export const NewestCard = ({ p, slotRef, onOpen }) => (
  <li className="flex min-w-0 flex-col">
    <span ref={slotRef} className="blocks-slot" aria-hidden="true" />
    <button type="button" onClick={() => onOpen(p)} className="blocks-card">
      <span className="flex items-center gap-2 text-sm">
        <span className="size-3 shrink-0 rounded-[3px]" style={{ background: SERIES[typeSlot(p.type)] }} aria-hidden="true" />
        <span className="truncate">{postedLabel(p.scrapedAt)}</span>
      </span>
      <span className="mt-1 block truncate text-base font-semibold sm:text-lg">{formatPrice(p.price, p.purpose, p.priceFormatted)}</span>
      <span className="block truncate text-sm">{p.title}</span>
      <span className="block truncate text-sm opacity-80">{placeLabel(p)}</span>
    </button>
  </li>
)

/** Every chapter with its answer, so the whole page can be read without scrolling. */
export const Timeline = ({ items, active, onGo }) => {
  const list = useRef(null)
  useEffect(() => {
    const row = list.current
    const item = row?.children[active]
    if (item) row.scrollTo({ left: item.offsetLeft - (row.clientWidth - item.clientWidth) / 2, behavior: 'smooth' })
  }, [active])
  return (
    <nav aria-label="Chapters" className="blocks-timeline">
      <ol ref={list} className="no-scrollbar relative flex overflow-x-auto">
        {items.map(({ label, value }, i) => (
          <li key={label} className="min-w-36 flex-1">
            <button type="button" aria-current={active === i ? 'step' : undefined} onClick={() => onGo(i)} className="blocks-step">
              <span className="block truncate text-sm">{label}</span>
              <span className="block truncate text-base font-semibold text-ink">{value}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

export const Figure = ({ to, label, value, note }) => (
  <li className="border-t border-line">
    <Link to={to} className="blocks-figure">
      <span className="blocks-display text-4xl sm:text-5xl">{value}</span>
      <span><span className="block text-base font-medium">{label}</span><span className="block text-sm text-muted">{note}</span></span>
    </Link>
  </li>
)
