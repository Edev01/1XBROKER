import { Link } from 'react-router-dom'
import { extractWhatsAppHealth, isWhatsAppConnected, needsWhatsAppRelink } from '../../api'
import { Mast } from '../../components/town/Landmarks'
import { SkeletonBlock } from '../../components/ui'
import { postedLabel } from '../../utils/propertyFormat'
import { Panel, PanelLink, StatusDot } from './Panel'

const STATES = {
  connected: { tone: 'success', title: 'Connected', text: 'New messages from your groups are being saved.' },
  attention: { tone: 'warning', title: 'Connected, but not saving messages', text: 'Link WhatsApp again to start receiving listings.' },
  disconnected: { tone: 'danger', title: 'Disconnected', text: 'New listings will not arrive until you link WhatsApp.' },
}

const timeOf = (value) => {
  const time = typeof value === 'number' ? value : new Date(value || NaN).getTime()
  return Number.isFinite(time) && time > 0 && time < Date.now() + 5 * 60000 ? time : null
}
const when = (time) => {
  const days = Math.floor((Date.now() - time) / 864e5)
  if (days < 1) return postedLabel(new Date(time).toISOString())
  const date = new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
  return `${date} (${days} day${days === 1 ? '' : 's'} ago)`
}

/**
 * `connected` is true, false, or null while it is still being checked.
 * `syncedAt` is when this app last got listings from the server, not when a WhatsApp message last arrived.
 */
const WhatsAppStatus = ({ connected, details, checkFailed, seenAt, syncedAt, newestListing, order }) => {
  const linked = details ? isWhatsAppConnected(details) : checkFailed ? null : connected
  if (linked == null) {
    return (
      <Panel title="WhatsApp status" order={order}>
        {checkFailed ? (
          <p className="text-sm text-muted">The connection could not be checked. <PanelLink to="/whatsapp">Open WhatsApp</PanelLink></p>
        ) : <SkeletonBlock className="h-10" />}
      </Panel>
    )
  }
  const state = !linked ? 'disconnected' : details && needsWhatsAppRelink(details) ? 'attention' : 'connected'
  const { tone, title, text } = STATES[state]
  const health = extractWhatsAppHealth(details)
  // The server keeps two dates and either can be the older one
  const lastMessage = Math.max(...[health.lastInboundAt, health.lastPostedAt].map(timeOf))
  const lastListing = timeOf(newestListing)
  const facts = [
    ['Last sync', timeOf(syncedAt)],
    // Listings come from messages, so a message date older than the newest listing is out of date
    lastMessage >= lastListing ? ['Last message', lastMessage] : null,
    ['Last new listing', lastListing],
    // Only worth saying once the link is gone
    linked ? null : ['Last seen connected', timeOf(seenAt)],
  ].filter((fact) => fact?.[1])
  return (
    <Panel title="WhatsApp status" order={order} actions={<Mast tone={tone} />}>
      <div className="flex items-start gap-3">
        <span className="mt-1.5"><StatusDot tone={tone} /></span>
        <div className="min-w-0 text-sm">
          <p className="font-medium text-ink">{title}</p>
          <p className="text-muted">{text}</p>
        </div>
      </div>
      {facts.length ? (
        <dl className="mt-4 divide-y divide-line border-t border-line text-sm">
          {facts.map(([label, time]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4 py-2.5 last:pb-0"><dt className="text-muted">{label}</dt><dd className="font-medium text-ink">{when(time)}</dd></div>
          ))}
        </dl>
      ) : null}
      {state === 'connected' ? null : (
        <Link to="/whatsapp" className="mt-4 flex h-10 items-center justify-center rounded-md bg-primary text-sm font-medium text-white transition hover:bg-primary-hover active:scale-[0.98]">Reconnect</Link>
      )}
    </Panel>
  )
}

export default WhatsAppStatus
