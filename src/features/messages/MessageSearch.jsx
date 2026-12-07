import { MessageSquareOff, Search, X } from 'lucide-react'
import { IconButton, EmptyState, SkeletonBlock } from '../../components/ui'
import { formatDateTime } from './messageData'

const Highlight = ({ text, query }) => {
  const term = query.trim()
  if (!term) return text
  const parts = String(text).split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'))
  // Splitting on a captured group puts every match at an odd position
  return parts.map((part, index) => (index % 2
    ? <mark key={index} className="rounded-sm bg-accent px-0.5 text-navy">{part}</mark>
    : part))
}

/** Finds messages in the open chat and jumps to them. */
const MessageSearch = ({ inbox }) => {
  const { messageSearchQuery: query, searchResults } = inbox
  const clear = () => {
    inbox.setMessageSearchQuery('')
    inbox.setSearchResults([])
    inbox.setHasMoreSearch(false)
  }

  return (
    <aside aria-label="Search this chat" className="absolute inset-0 z-20 flex animate-fadeIn flex-col border-l border-line bg-surface lg:static lg:w-80 lg:shrink-0">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <h3 className="text-base font-semibold">Search this chat</h3>
        <IconButton icon={X} label="Close search" className="-mr-2" onClick={() => { clear(); inbox.setIsSearchOpen(false) }} />
      </div>
      <label className="relative m-4 mt-2 block">
        <span className="sr-only">Search messages</span>
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted" aria-hidden="true" />
        <input
          ref={inbox.searchInputRef}
          type="search"
          value={query}
          onChange={(event) => inbox.setMessageSearchQuery(event.target.value)}
          placeholder="Area, price or sender"
          className="h-10 w-full rounded-md border border-line-strong bg-surface pl-9 pr-3 text-sm placeholder:text-muted"
        />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line" onScroll={inbox.handleSearchResultsScroll}>
        {!query.trim() ? (
          <p className="p-4 text-sm text-muted">Type a word to find it in this chat. Choose a result to jump to the message.</p>
        ) : inbox.searchingMessages && !searchResults.length ? (
          <div role="status" aria-label="Searching messages" className="space-y-4 p-4">
            {[1, 2, 3].map((n) => <SkeletonBlock key={n} className="h-14 w-full" />)}
          </div>
        ) : !searchResults.length ? (
          <EmptyState icon={MessageSquareOff} title="No messages found" description="Try a shorter word or a different spelling." />
        ) : (
          <ul className="divide-y divide-line">
            {searchResults.map((message) => (
              <li key={message.id}>
                <button type="button" onClick={() => inbox.handleJumpToMessage(message.id)} className="w-full px-4 py-3 text-left transition-colors hover:bg-canvas">
                  <span className="flex justify-between gap-3 text-xs text-muted">
                    <span className="truncate font-medium text-ink">{message.fromMe ? 'You' : message.senderName}</span>
                    <span className="shrink-0">{formatDateTime(message.createdAt)}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-sm text-ink"><Highlight text={message.body} query={query} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {inbox.loadingMoreSearch ? <p role="status" className="p-4 text-center text-sm text-muted">Loading more results…</p> : null}
      </div>
    </aside>
  )
}

export default MessageSearch
