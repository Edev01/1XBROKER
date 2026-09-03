export const getSubscriptionInfo = (user) => {
 if (!user) return { isExpired: false, daysLeft: 0, planLabel: '', isAdmin: false }

 if (user.role === 'admin') {
 return { isExpired: false, daysLeft: null, planLabel: 'Admin', isAdmin: true }
 }

 const localUsers = JSON.parse(localStorage.getItem('local_users') || '[]')
 const localUser = localUsers.find((u) => u.email?.toLowerCase() === user.email?.toLowerCase())
 const subEndDateStr = localUser?.subscriptionEndDate || user?.subscriptionEndDate

 let endDate = subEndDateStr ? new Date(subEndDateStr) : null
 if (!endDate || isNaN(endDate.getTime())) {
 const joined = (localUser?.joinedAt || user?.joinedAt) ? new Date(localUser?.joinedAt || user?.joinedAt) : new Date()
 endDate = new Date(joined)
 endDate.setMonth(endDate.getMonth() + 6)
 }

 const diffDays = Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))

 return {
 isExpired: diffDays <= 0,
 daysLeft: diffDays > 0 ? diffDays : 0,
 planLabel: '6 Mo Plan',
 isAdmin: false,
 endDateStr: endDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
 }
}
