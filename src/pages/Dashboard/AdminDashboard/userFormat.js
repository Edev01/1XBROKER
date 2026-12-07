const BILLING = {
  complimentary: { label: 'Free access', tone: 'info' },
  active: { label: 'Paid', tone: 'success' },
  past_due: { label: 'Past due', tone: 'warning' },
  unpaid: { label: 'Unpaid', tone: 'danger' },
  canceled: { label: 'Cancelled', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  refunded: { label: 'Refunded', tone: 'neutral' },
}

export const billingStatus = (value) => {
  const key = String(value || 'unpaid').toLowerCase()
  return BILLING[key] || { label: (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' '), tone: 'neutral' }
}

/** Admins never pay, whatever their record says. */
export const billingBadge = (user) => (
  billingStatus(user.role === 'admin' ? 'complimentary' : user.billingStatus || user.subscriptionStatus)
)

export const daysLeftText = (count) => `${count} day${count === 1 ? '' : 's'}`

export const formatCount = (value) => Number(value || 0).toLocaleString('en-US')

export const formatDate = (value, withTime = false) => {
  const date = new Date(value || NaN)
  if (Number.isNaN(date.getTime())) return 'Not recorded'
  return date.toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}
