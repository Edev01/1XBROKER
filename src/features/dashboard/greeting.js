const partOfDay = (hour) => {
  if (hour >= 5 && hour < 12) return 'Good morning'
  return hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening'
}

export const greetingFor = (user, now = new Date()) => {
  const name = String(user?.fullName || user?.name || '').trim().split(/\s+/)[0]
  return `${partOfDay(now.getHours())}${name ? `, ${name}` : ''}`
}

export const longDate = (now = new Date()) => now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
