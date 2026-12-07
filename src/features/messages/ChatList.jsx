import { useState } from 'react'
import { BellOff, BellRing, Eraser, ListChecks, MessagesSquare, Pin, PinOff, RefreshCw, Search, Trash2, X } from 'lucide-react'
import Island from '../../components/town/Island'
import Sky from '../../components/town/Sky'
import { cn } from '../../lib/cn'
import { contactLabel } from '../../lib/contact'
import { ActionMenu, Badge, Button, Checkbox, EmptyState, IconButton, MenuPanel, Notice, SkeletonBlock, Tabs, pointOf } from '../../components/ui'
import ChatAvatar from './ChatAvatar'
import { formatDateTime, formatTimeOnly } from './messageData'

const FILTERS = [
  { id: 'monitored', label: 'Monitored' },
  { id: 'all', label: 'All chats' },
]

const chatActions = (inbox, chat) => {
  const pinned = inbox.pinnedJids.includes(chat.jid)
  const busy = inbox.monitoringIds.includes(chat.jid)
  return [
    { label: inbox.selectedJidSet.has(chat.jid) ? 'Unselect chat' : 'Select chat', icon: ListChecks, disabled: busy, onSelect: () => inbox.toggleChatSelection(chat) },
    { label: pinned ? 'Unpin chat' : 'Pin to top', icon: pinned ? PinOff : Pin, onSelect: () => inbox.togglePinChat(chat) },
    { label: chat.isMonitored ? 'Stop monitoring' : 'Monitor chat', icon: chat.isMonitored ? BellOff : BellRing, disabled: busy, onSelect: () => inbox.handleToggleMonitorSingle(chat) },
    null,
    { label: 'Clear messages', icon: Eraser, onSelect: () => inbox.handleClearChatFromDropdown(chat) },
    { label: 'Delete chat', icon: Trash2, danger: true, onSelect: () => inbox.handleDeleteChatFromDropdown(chat) },
  ]
}

const ChatRow = ({ inbox, chat, onContextMenu }) => {
  const active = chat.jid === inbox.selectedChatId
  const kind = contactLabel(chat.jid)
  return (
    <li
      onContextMenu={(event) => onContextMenu(event, chat)}
      className={cn('relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas', active && 'bg-brand-50 hover:bg-brand-50 dark:bg-sunken dark:hover:bg-sunken')}
    >
      {active ? <span className="absolute inset-y-0 left-0 w-1 bg-accent-deep" aria-hidden="true" /> : null}
      {inbox.selectedJids.length ? (
        <input
          type="checkbox"
          aria-label={`Select ${chat.name}`}
          checked={inbox.selectedJidSet.has(chat.jid)}
          disabled={inbox.monitoringIds.includes(chat.jid)}
          onChange={() => inbox.toggleChatSelection(chat)}
          className="relative z-10 size-5 shrink-0 accent-steel dark:accent-accent"
        />
      ) : null}
      <ChatAvatar chat={chat} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-current={active || undefined}
            onClick={() => inbox.handleSelectChat(chat.jid)}
            className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0"
          >
            {chat.name}
          </button>
          {inbox.pinnedJids.includes(chat.jid) ? <Pin className="size-3.5 shrink-0 text-muted" aria-label="Pinned" /> : null}
        </div>
        <p className="mt-1 flex items-center gap-2 text-xs text-muted">
          {chat.isMonitored ? <Badge tone="success">Monitored</Badge> : <Badge>Not monitored</Badge>}
          <span className="truncate">{chat.createdAt ? formatDateTime(chat.createdAt) : kind}</span>
        </p>
      </div>
      <ActionMenu label={`Actions for ${chat.name}`} items={chatActions(inbox, chat)} className="relative z-10 -mr-2" />
    </li>
  )
}

const SelectionBar = ({ inbox }) => (
  <div className="flex flex-wrap items-center gap-1 border-b border-line bg-brand-50 py-2 pl-2 pr-3 dark:bg-sunken">
    <IconButton icon={X} label="Clear selection" className="!size-9" onClick={inbox.clearChatListSelection} />
    <span className="mr-auto text-sm font-medium" role="status">{inbox.selectedJids.length} selected</span>
    {inbox.selectedUnmonitoredJids.length ? (
      <Button size="sm" variant="secondary" icon={BellRing} disabled={inbox.monitoringIds.length > 0} onClick={inbox.handleMonitorSelected}>
        Monitor {inbox.selectedUnmonitoredJids.length}
      </Button>
    ) : null}
    {inbox.selectedMonitoredJids.length ? (
      <Button size="sm" variant="secondary" icon={BellOff} disabled={inbox.monitoringIds.length > 0} onClick={inbox.handleUnmonitorSelected}>
        Stop {inbox.selectedMonitoredJids.length}
      </Button>
    ) : null}
    <IconButton icon={Trash2} className="!size-9" label={`Delete ${inbox.selectedJids.length} selected`} disabled={inbox.deletingJids.length > 0} onClick={() => inbox.promptDeleteChats(inbox.selectedJids, inbox.visibleChats.find((c) => c.jid === inbox.selectedJids[0])?.name)} />
  </div>
)

const syncText = ({ lastSyncedAt, lastSyncNote }) => {
  if (!lastSyncedAt) return 'Checking for chats…'
  const result = { same: ', no new chats', new: ', new chats added' }[lastSyncNote] || ''
  return `Checked ${formatTimeOnly(lastSyncedAt)}${result}`
}

const ChatList = ({ inbox, className }) => {
  const [context, setContext] = useState(null)
  const { visibleChats, activeChatsTotal, chatFilter, searchTerm } = inbox
  const firstLoad = (inbox.loadingChats || inbox.filterLoading[chatFilter]) && !visibleChats.length

  return (
    <section aria-label="Chats" className={cn('min-h-0 flex-col border-r border-line bg-surface', className)}>
      <div className="town-stage relative shrink-0 overflow-hidden p-4 pb-9 text-ink">
        <Sky />
        <Island name="chats" icon={MessagesSquare} size={3} signs={1} className="absolute -top-2 right-14 h-20" />
        <div className="relative">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Messages</h1>
              <p className="text-xs text-muted">{syncText(inbox)}</p>
            </div>
            <IconButton icon={RefreshCw} label="Refresh chats" disabled={inbox.loadingChats} onClick={() => inbox.refreshChats()} className={cn('-mr-2 -mt-1', inbox.loadingChats && '[&>svg]:animate-spin')} />
          </div>
          <p className="mt-2 text-sm text-muted">
            <span className="font-medium text-ink">{inbox.messagesTotal.toLocaleString('en-US')}</span> messages saved.{' '}
            <span className="font-medium text-ink">{inbox.monitoredChatsTotal.toLocaleString('en-US')}</span> of{' '}
            <span className="font-medium text-ink">{(inbox.unfilteredAllChatsTotal || inbox.monitoredChatsTotal).toLocaleString('en-US')}</span> chats monitored for listings.
          </p>
        </div>
      </div>
      <div className="relative -mt-6 shrink-0 space-y-3 border-b border-line px-4 pb-4">
        <label className="relative block">
          <span className="sr-only">Search chats</span>
          <Search className="pointer-events-none absolute left-4 top-4 size-4 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => inbox.setSearchTerm(event.target.value)}
            placeholder="Search chats"
            className="h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-sm shadow-lg placeholder:text-muted hover:border-accent-deep"
          />
        </label>
        <Tabs round label="Which chats to show" tabs={FILTERS} value={chatFilter} onChange={inbox.handleFilterChange} />
      </div>

      {inbox.selectedJids.length ? <SelectionBar inbox={inbox} /> : null}

      {visibleChats.length ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 text-muted">
          <Checkbox label="Select all shown" checked={inbox.allVisibleSelected} onChange={inbox.toggleVisibleSelection} />
          <span className="text-xs tabular-nums">{visibleChats.length}{activeChatsTotal > visibleChats.length ? ` of ${activeChatsTotal}` : ''}</span>
        </div>
      ) : null}

      <div ref={inbox.chatListContainerRef} onScroll={inbox.handleChatListScroll} className="min-h-0 flex-1 overflow-y-auto">
        {inbox.error ? (
          <Notice tone="danger" title="Chats could not be loaded" className="m-4" action={<Button size="sm" variant="secondary" onClick={() => inbox.refreshChats()}>Try again</Button>}>{inbox.error}</Notice>
        ) : firstLoad ? (
          <div role="status" aria-label="Loading chats" className="space-y-5 p-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center gap-3">
                <SkeletonBlock className="size-10 rounded-full" />
                <div className="flex-1 space-y-2"><SkeletonBlock className="h-4 w-36" /><SkeletonBlock className="h-3 w-24" /></div>
              </div>
            ))}
          </div>
        ) : !visibleChats.length ? (
          <EmptyState
            icon={MessagesSquare}
            title={searchTerm ? 'No chats match your search' : chatFilter === 'monitored' ? 'No monitored chats yet' : 'No chats yet'}
            description={searchTerm
              ? 'Check the spelling or search for part of the name.'
              : chatFilter === 'monitored'
                ? 'Choose the groups Datalou should check for listings.'
                : 'Chats appear here once WhatsApp is linked.'}
            action={searchTerm
              ? <Button variant="secondary" onClick={() => inbox.setSearchTerm('')}>Clear search</Button>
              : chatFilter === 'monitored' ? <Button onClick={() => inbox.handleFilterChange('all')}>Show all chats</Button> : null}
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {visibleChats.map((chat) => (
                <ChatRow
                  key={chat.jid}
                  inbox={inbox}
                  chat={chat}
                  onContextMenu={(event, target) => {
                    event.preventDefault()
                    setContext({ at: pointOf(event), chat: target })
                  }}
                />
              ))}
            </ul>
            {inbox.loadingMoreChats ? <p role="status" className="p-4 text-center text-sm text-muted">Loading more chats…</p> : null}
          </>
        )}
      </div>

      {context ? (
        <MenuPanel at={context.at} label={`Actions for ${context.chat.name}`} items={chatActions(inbox, context.chat)} onClose={() => setContext(null)} />
      ) : null}
    </section>
  )
}

export default ChatList
