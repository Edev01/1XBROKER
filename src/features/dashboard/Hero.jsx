import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { DURATION, EASE } from '../../lib/motion'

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
