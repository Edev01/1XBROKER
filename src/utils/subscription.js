export const getSubscriptionInfo = (user) => {
  if (!user) return { isExpired: false, daysLeft: 0, planLabel: '', isAdmin: false, paywall: false }

  if (user.role === 'admin') {
    return { isExpired: false, daysLeft: null, planLabel: 'Admin', isAdmin: true, paywall: false, canPay: false, status: 'complimentary' }
  }

  const billing = user.billing || {}
  const status = billing.status || user.subscriptionStatus || user.billingStatus || 'unpaid'
  const paywall = status !== 'complimentary' && (billing.paywall === true || billing.allowed === false)
  const graceUntil = billing.graceUntil || user.graceUntil || null
  const periodEnd = billing.currentPeriodEnd || user.subscriptionEndDate || null

  // Active paid period counts down to period end; grace / unpaid counts down to graceUntil.
  let end = null
  if (status === 'active' && periodEnd) {
    const periodDate = new Date(periodEnd)
    end = !Number.isNaN(periodDate.getTime()) && periodDate.getTime() >= Date.now()
      ? periodEnd
      : (graceUntil || periodEnd)
  } else {
    end = graceUntil || periodEnd || user.subscriptionEndDate
  }

  const endDate = end ? new Date(end) : null
  const diffDays = endDate && !Number.isNaN(endDate.getTime())
    ? Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null

  const labels = {
    complimentary: 'Complimentary',
    active: 'PKR 7,000 / month',
    past_due: 'Past due',
    unpaid: 'Unpaid',
    canceled: 'Canceled',
  }

  const canPay = !['complimentary', 'active'].includes(status)
  const fromApi = billing.daysLeft
  const daysLeft = status === 'complimentary'
    ? null
    : (typeof fromApi === 'number'
      ? fromApi
      : (diffDays != null && diffDays > 0 ? diffDays : 0))

  return {
    isExpired: paywall,
    paywall,
    canPay,
    status,
    daysLeft,
    planLabel: labels[status] || 'PKR 7,000 / month',
    isAdmin: false,
    endDateStr: endDate && !Number.isNaN(endDate.getTime())
      ? endDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
      : '',
    amountPkr: billing.amountPkr || 7000,
    graceDays: billing.graceDays || 5,
  }
}

/** Admin table helper — days left from API billing fields or raw user list row. */
export const getAdminDaysLeft = (user) => {
  if (!user || user.role === 'admin') return null
  const status = String(user.billingStatus || user.subscriptionStatus || user.billing?.status || 'unpaid').toLowerCase()
  if (status === 'complimentary') return null
  if (typeof user.billing?.daysLeft === 'number') return user.billing.daysLeft
  if (typeof user.daysLeft === 'number') return user.daysLeft

  const now = Date.now()
  const grace = user.graceUntil || user.grace_until || user.billing?.graceUntil
  const period = user.subscriptionEndDate || user.current_period_end || user.billing?.currentPeriodEnd
  let end = null
  if (status === 'active' && period) {
    const p = new Date(period).getTime()
    end = !Number.isNaN(p) && p >= now ? period : (grace || period)
  } else {
    end = grace || period
  }
  if (!end) return null
  const t = new Date(end).getTime()
  if (Number.isNaN(t)) return null
  if (t < now) return 0
  return Math.ceil((t - now) / (1000 * 60 * 60 * 24))
}
