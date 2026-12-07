import { useReducedMotion } from 'framer-motion'

export const n = (value) => Number(value).toLocaleString('en-US')
export const AXIS = { tickLine: false, axisLine: false, tick: { fill: 'var(--color-muted)', fontSize: 13 } }
export const HOVER = { fill: 'var(--color-sunken)', opacity: 0.7 }
export const SERIES = ['var(--color-series-1)', 'var(--color-series-2)', 'var(--color-series-3)', 'var(--color-series-4)', 'var(--color-line-strong)']
export const countAxis = { allowDecimals: false, width: 48, tickFormatter: n, ...AXIS }

export const useChartMotion = () => ({ isAnimationActive: !useReducedMotion(), animationDuration: 600, animationEasing: 'ease-out' })
