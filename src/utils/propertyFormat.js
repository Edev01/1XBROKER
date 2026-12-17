/** "null", blanks, and missing values are not a price. */
export const isMissingText = (value) => {
  if (value == null) return true
  const text = String(value).trim().toLowerCase()
  return !text || text === 'null' || text === 'undefined' || text === 'nan' || text === 'n/a' || text === 'na'
}

export const cleanText = (value) => (isMissingText(value) ? '' : String(value).trim())

/** Price as written in the message when there is one, otherwise built from the number. */
export const formatPrice = (price, purpose, priceFormatted, asBudget = false) => {
  let label = ''
  if (!isMissingText(priceFormatted)) {
    label = String(priceFormatted).trim()
  } else if (price == null || Number.isNaN(Number(price)) || Number(price) <= 0) {
    label = 'Not mentioned'
  } else if (purpose === 'Rent') {
    label = `PKR ${price.toLocaleString()}/mo`
  } else if (price >= 10000000) {
    label = `PKR ${(price / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`
  } else if (price >= 100000) {
    label = `PKR ${(price / 100000).toFixed(0)} Lac`
  } else {
    label = `PKR ${price.toLocaleString()}`
  }
  label = label.replace(/^@\s*/, '').trim()
  if (!asBudget) return label
  if (!label || /not mentioned|on\s+call/i.test(label)) return 'Not mentioned'
  const amount = label
    .replace(/^(budget|demand|price|pkr)\s+/i, '')
    .replace(/^@\s*/, '')
    .trim()
  if (!amount) return 'Budget on Call'
  return `Budget ${amount}`
}

export const STATUS_TONES = { AVAILABLE: 'success', SOLD: 'danger', RENTED: 'warning', ON_HOLD: 'warning' }

/** "ON_HOLD" becomes "On hold". */
export const statusLabel = (status) => {
  const text = String(status || 'AVAILABLE').toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Short posting date: "20 min ago", "5 hours ago", then the date itself. */
export const postedLabel = (value) => {
  const time = new Date(value || NaN).getTime()
  if (Number.isNaN(time)) return ''
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000))
  if (minutes < 60) return minutes < 2 ? 'Just now' : `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const sizeLabel = ({ area, areaUnit }) => (
  Number(area) > 0 ? `${Number(area).toLocaleString('en-US')} ${areaUnit || ''}`.trim() : ''
)

/** Area and city, without naming the city twice. */
export const placeLabel = ({ location, city }) => (
  city && !String(location || '').toLowerCase().includes(String(city).toLowerCase())
    ? [location, city].filter(Boolean).join(', ')
    : location || city || ''
)

export const purposeLabel = ({ purpose }) => `For ${!purpose || purpose === 'Buy' ? 'sale' : String(purpose).toLowerCase()}`

/** The agent's private note, when there is one. */
export const noteOf = ({ comments }) => String(comments?.[0]?.comment || comments?.[0]?.text || '').trim()
