import { StatStrip } from '../../components/ui'

const greeting = (hour) => {
  if (hour < 12) return 'Good morning'
  return hour < 17 ? 'Good afternoon' : 'Good evening'
}

const firstName = (user) => String(user?.fullName || user?.name || '').trim().split(/\s+/)[0]

/** Greeting and key figures above the search form. */
const HomeHeader = ({ user, stats, favouriteCount }) => {
  const name = firstName(user)
  const items = [
    stats.total != null || stats.loading ? { label: 'Total listings', value: stats.total } : null,
    stats.today != null || stats.loading ? { label: 'New today', value: stats.today, suffix: stats.todayCapped ? '+' : '' } : null,
    favouriteCount != null || stats.loading ? { label: 'Your favourites', value: favouriteCount } : null,
  ].filter(Boolean)

  return (
    <div className="page-enter mx-auto w-full max-w-5xl px-4 pt-8 sm:px-6 lg:pt-12">
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{greeting(new Date().getHours())}{name ? `, ${name}` : ''}</h1>
      <p className="mt-1 text-sm text-muted">Search the listings from your WhatsApp groups.</p>
      {items.length ? <StatStrip items={items} loading={stats.loading} className="mt-6" /> : null}
    </div>
  )
}

export default HomeHeader
