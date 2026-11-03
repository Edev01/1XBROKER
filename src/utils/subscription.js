export const getSubscriptionInfo = (user) => {
  if (!user) return { isExpired: false, daysLeft: 0, planLabel: '', isAdmin: false, paywall: false }

  if (user.role === 'admin') {
    return { isExpired: false, daysLeft: null, planLabel: 'Admin', isAdmin: true, paywall: false, canPay: false, status: 'complimentary' }
  }

  const billing = user.billing || {}
  const status = billing.status || user.subscriptionStatus || 'unpaid'
  const paywall = status !== 'complimentary' && (billing.paywall === true || billing.allowed === false)
  const end = billing.graceUntil || billing.currentPeriodEnd || user.subscriptionEndDate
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

  return {
    isExpired: paywall,
    paywall,
    canPay,
    status,
    daysLeft: status === 'complimentary' ? null : (diffDays != null && diffDays > 0 ? diffDays : 0),
    planLabel: labels[status] || 'PKR 7,000 / month',
    isAdmin: false,
    endDateStr: endDate && !Number.isNaN(endDate.getTime())
      ? endDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
      : '',
    amountPkr: billing.amountPkr || 7000,
  }
}
