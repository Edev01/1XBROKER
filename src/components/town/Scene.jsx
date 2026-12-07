import { useRef } from 'react'
import { useInView } from 'framer-motion'
import { cn } from '../../lib/cn'

/** A drawing that builds itself when it scrolls into view, and only once. Decorative: the words beside it carry the meaning. */
const Scene = ({ className, children }) => {
  const ref = useRef(null)
  const seen = useInView(ref, { once: true, amount: 0.3 })
  return <span ref={ref} className={cn('graph relative block', seen && 'graph-on', className)} aria-hidden="true">{children}</span>
}

export default Scene
