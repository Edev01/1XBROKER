/** Shared motion settings. Everything stays between 150 and 300ms. */
export const EASE = [0.2, 0, 0, 1]

export const DURATION = { fast: 0.15, base: 0.2, slow: 0.28 }

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.base, ease: EASE },
}

export const pop = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 8, scale: 0.98 },
  transition: { duration: DURATION.base, ease: EASE },
}

export const slideFrom = (side) => {
  const offset = { left: { x: '-100%' }, right: { x: '100%' }, bottom: { y: '100%' } }[side]
  return {
    initial: offset,
    animate: { x: 0, y: 0 },
    exit: offset,
    transition: { duration: DURATION.slow, ease: EASE },
  }
}
