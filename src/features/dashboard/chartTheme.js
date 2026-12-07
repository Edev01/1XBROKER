export const n = (value) => Number(value).toLocaleString('en-US')
export const SERIES = ['var(--color-series-1)', 'var(--color-series-2)', 'var(--color-series-3)', 'var(--color-series-4)', 'var(--color-line-strong)']
export const counted = (value, [one, many]) => `${n(value)} ${value === 1 ? one : many}`
