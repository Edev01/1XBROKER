import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { DURATION, EASE } from '../../lib/motion'

const greeting = (hour) => {
  if (hour >= 5 && hour < 12) return 'Good morning'
  return hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening'
}

const firstName = (user) => String(user?.fullName || user?.name || '').trim().split(/\s+/)[0]

/** Full-width night banner. `art` is drawn behind the text, `bar` floats over the lower edge. */
export const Hero = ({ user, art, bar, tall = false, children }) => {
  const now = new Date()
  const name = firstName(user)
  return (
    <>
      {/* "dark" keeps the banner's text and colours the same in light mode */}
      <section aria-label="Welcome" className={cn('dark relative bg-navy text-ink', tall && 'sm:min-h-[27rem]')}>
        <div className="hero-backdrop pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
        {art}
        <div className={cn('relative mx-auto max-w-[1600px] px-5 pt-9 sm:px-8 sm:pb-20 lg:px-12', tall ? 'pb-40' : 'pb-20')}>
          <p className="banner-enter text-sm text-brand-200">
            {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <h1 style={{ '--step': 1 }} className="banner-enter mt-1 text-2xl font-semibold tracking-tight sm:text-[2rem] sm:leading-10">
            {greeting(now.getHours())}{name ? `, ${name}` : ''}
          </h1>
          <div style={{ '--step': 2 }} className="banner-enter">{children}</div>
        </div>
      </section>
      <div className="content-enter relative z-30 -mt-9 px-4 sm:px-6">{bar}</div>
    </>
  )
}

/** Example searches that take turns inside an empty field. Still with reduced motion or while `paused`. */
export const RotatingHint = ({ examples, paused }) => {
  const reduceMotion = useReducedMotion()
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (paused || reduceMotion) return undefined
    const id = setInterval(() => setIndex((i) => (i + 1) % examples.length), 3200)
    return () => clearInterval(id)
  }, [paused, reduceMotion, examples.length])

  return (
    <span data-hint className="pointer-events-none absolute inset-y-0 left-12 right-4 z-[1] flex items-center overflow-hidden text-base text-muted" aria-hidden="true">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: DURATION.base, ease: EASE }}
          className="truncate"
        >
          {examples[index % examples.length]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export const HERO_BAR = 'mx-auto flex max-w-4xl items-center gap-1 rounded-full border border-line bg-surface p-2 shadow-xl transition focus-within:border-accent-deep'
export const HERO_FIELD = 'h-12 w-full rounded-full bg-transparent pl-12 pr-10 text-base text-ink'
export const HERO_BUTTON = 'h-12 shrink-0 rounded-full bg-primary px-5 text-base font-medium text-white transition duration-150 hover:bg-primary-hover active:scale-[0.98] sm:px-8'
