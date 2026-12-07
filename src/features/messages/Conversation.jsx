import { Fragment, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, BellOff, BellRing, Copy, EllipsisVertical, Eraser, ListChecks, MessageSquareText, Pin, PinOff, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { contactLabel } from '../../lib/contact'
import { DURATION, EASE } from '../../lib/motion'
import { ActionMenu, Button, EmptyState, IconButton, MenuPanel, Notice, SkeletonBlock, pointOf } from '../../components/ui'
import ChatAvatar from './ChatAvatar'
import MessageSearch from './MessageSearch'
import { formatTimeOnly } from './messageData'

const dayLabel = (value) => {
  const date = new Date(value || NaN)
  if (Number.isNaN(date.getTime())) return 'Date not known'
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

const conversationActions = (inbox, chat) => {
  const pinned = inbox.pinnedJids.includes(chat.jid)
  return [
    { label: 'Search this chat', icon: Search, onSelect: () => inbox.setIsSearchOpen(true) },
    {
      label: 'Select messages',
      icon: ListChecks,
      onSelect: () => {
        inbox.setIsSelectionMode(true)
        inbox.setSelectedMessageIds([])
      },
    },
    null,
    { label: pinned ? 'Unpin chat' : 'Pin to top', icon: pinned ? PinOff : Pin, onSelect: () => inbox.togglePinChat(chat) },
    { label: chat.isMonitored ? 'Stop monitoring' : 'Monitor chat', icon: chat.isMonitored ? BellOff : BellRing, onSelect: () => inbox.handleToggleMonitorSingle(chat) },
    { label: 'Close chat', icon: X, onSelect: inbox.handleCloseChat },
    null,
    { label: 'Clear messages', icon: Eraser, onSelect: () => inbox.promptClearChat(chat) },
    { label: 'Delete chat', icon: Trash2, danger: true, onSelect: () => inbox.promptDeleteChats([chat.jid], chat.name) },
  ]
}

const messageActions = (inbox, message, setToast) => [
  {
    label: 'Copy text',
    icon: Copy,
    disabled: !message.body,
    onSelect: () => navigator.clipboard.writeText(message.body).then(
      () => setToast?.({ type: 'success', message: 'Message copied' }),
      () => setToast?.({ type: 'error', message: 'The browser did not allow copying. Select the text and copy it instead.' }),
    ),
  },
  {
    label: 'Select message',
    icon: ListChecks,
    onSelect: () => {
      inbox.setIsSelectionMode(true)
      inbox.toggleSelectMessage(message.id)
    },
  },
  null,
  { label: 'Delete message', icon: Trash2, danger: true, onSelect: () => inbox.promptDeleteMessage(message) },
]

const Message = ({ inbox, message, setToast, onContextMenu }) => {
  const selected = inbox.selectedMsgIdSet.has(message.id)
  const mine = message.fromMe
  const quiet = mine ? 'text-brand-100' : 'text-muted'
  return (
    <div
      id={`msg-${message.id}`}
      className={cn(
        'group flex items-start gap-3 rounded-2xl p-1 transition-opacity',
        mine && 'justify-end',
        selected && 'bg-brand-100 dark:bg-sunken',
        inbox.highlightedMsgId === message.id && 'whatsapp-highlight',
        inbox.deletingMessageIds.includes(message.id) && 'opacity-50',
      )}
    >
      {inbox.isSelectionMode ? (
        <input
          type="checkbox"
          aria-label={`Select message from ${mine ? 'you' : message.senderName}`}
          checked={selected}
          onChange={() => inbox.toggleSelectMessage(message.id)}
          className="mr-auto mt-3 size-5 shrink-0 accent-steel dark:accent-accent"
        />
      ) : null}
      <div
        onContextMenu={onContextMenu}
        onClick={inbox.isSelectionMode ? () => inbox.toggleSelectMessage(message.id) : undefined}
        className={cn(
          'min-w-0 max-w-[min(42rem,88%)] rounded-2xl border py-2 pl-3.5 pr-1.5',
          mine ? 'on-navy border-transparent bg-steel text-white dark:bg-primary' : 'border-line bg-surface text-ink',
          inbox.isSelectionMode && 'cursor-pointer',
          inbox.isSelectionMode && !mine && 'mr-auto',
        )}
      >
        <div className="flex items-center gap-3">
          <p className={cn('min-w-0 flex-1 truncate text-sm font-medium', mine ? 'text-white' : 'text-link')}>{mine ? 'You' : message.senderName}</p>
          {inbox.isSelectionMode ? null : (
            <ActionMenu
              label={`Actions for message from ${mine ? 'you' : message.senderName}`}
              items={messageActions(inbox, message, setToast)}
              className={cn('!size-8', mine && '!text-brand-100 hover:!bg-white/15')}
            />
          )}
        </div>
        <p className="whitespace-pre-wrap break-words pr-2 text-sm leading-6">{message.body || `[${message.type}]`}</p>
        <p className={cn('mt-1 flex justify-end gap-3 pr-2 text-xs tabular-nums', quiet)}>
          <span className="truncate" title="Reference number">Ref {message.id}</span>
          <span className="shrink-0">{formatTimeOnly(message.createdAt)}</span>
        </p>
      </div>
    </div>
  )
}

const MessageList = ({ inbox, setToast, onMessageMenu }) => {
  const { messages } = inbox
  if (inbox.loadingMessages) {
    return (
      <div role="status" aria-label="Loading messages" className="space-y-4">
        {['w-80', 'w-64', 'w-96', 'w-72'].map((width, index) => (
          <SkeletonBlock key={width} className={cn('h-20 max-w-[80%] rounded-2xl', width, index === 1 && 'ml-auto')} />
        ))}
      </div>
    )
  }
  if (inbox.messageError) {
    return (
      <Notice tone="danger" title="Messages could not be loaded" action={<Button size="sm" variant="secondary" onClick={() => inbox.loadMessages(inbox.selectedChatId)}>Try again</Button>}>
        {inbox.messageError}
      </Notice>
    )
  }
  if (!messages.length) {
    return (
      <EmptyState
        icon={MessageSquareText}
        title="No saved messages"
        description={inbox.selectedChat.isMonitored ? 'New messages from this chat will appear here.' : 'Monitor this chat to start saving its messages.'}
        action={inbox.selectedChat.isMonitored ? null : <Button onClick={() => inbox.handleToggleMonitorSingle(inbox.selectedChat)}>Monitor chat</Button>}
      />
    )
  }
  return (
    <div className="space-y-2">
      <div ref={inbox.olderSentinelRef} className="h-px w-full" />
      {inbox.loadingOlder ? <p role="status" className="text-center text-sm text-muted">Loading older messages…</p> : null}
      {inbox.hasMoreOlder && !inbox.loadingOlder ? (
        <div className="flex justify-center"><Button size="sm" variant="ghost" onClick={() => inbox.loadOlderMessages()}>Load older messages</Button></div>
      ) : null}
      {messages.map((message, index) => {
        const day = dayLabel(message.createdAt)
        return (
          <Fragment key={message.id}>
            {index === 0 || day !== dayLabel(messages[index - 1].createdAt) ? (
              <p className="py-3 text-center text-xs font-medium text-muted">{day}</p>
            ) : null}
            <Message inbox={inbox} message={message} setToast={setToast} onContextMenu={(event) => onMessageMenu(event, message)} />
          </Fragment>
        )
      })}
      <div ref={inbox.messagesEndRef} />
    </div>
  )
}

const Conversation = ({ inbox, setToast, className }) => {
  const [context, setContext] = useState(null)
  const chat = inbox.selectedChat
  const count = inbox.selectedMessageIds.length

  const openMenu = (event, message) => {
    event.preventDefault()
    event.stopPropagation()
    setContext({ at: pointOf(event), message })
  }

  if (!chat) {
    return (
      <section aria-label="Conversation" className={cn('min-h-0 min-w-0 flex-col items-center justify-center bg-canvas', className)}>
        <EmptyState icon={MessageSquareText} title="Choose a chat" description="Its saved messages will open here." />
      </section>
    )
  }

  return (
    <section aria-label={`Conversation with ${chat.name}`} className={cn('min-h-0 min-w-0 flex-col bg-canvas', className)}>
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-surface px-2 py-2 sm:px-4">
        <IconButton icon={ArrowLeft} label="Back to chats" className="md:hidden" onClick={() => inbox.setShowMobileMessages(false)} />
        <ChatAvatar key={chat.jid} chat={chat} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{chat.name}</h2>
          <p className="truncate text-xs text-muted">{contactLabel(chat.jid)}{chat.isMonitored ? ', monitored for listings' : ', not monitored'}</p>
        </div>
        <IconButton icon={Search} label="Search this chat" aria-pressed={inbox.isSearchOpen} onClick={() => inbox.setIsSearchOpen((open) => !open)} />
        <IconButton icon={RefreshCw} label="Reload messages" disabled={inbox.loadingMessages} onClick={() => inbox.loadMessages(chat.jid)} className="max-sm:hidden" />
        <ActionMenu label="Chat actions" icon={EllipsisVertical} items={conversationActions(inbox, chat)} />
      </header>

      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            ref={inbox.messagesContainerRef}
            onScroll={inbox.handleMessagesScroll}
            onContextMenu={(event) => openMenu(event, null)}
            className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6"
          >
            <MessageList inbox={inbox} setToast={setToast} onMessageMenu={openMenu} />
          </div>
          <AnimatePresence initial={false}>
            {inbox.isSelectionMode ? (
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: 'auto' }}
                exit={{ height: 0 }}
                transition={{ duration: DURATION.base, ease: EASE }}
                className="shrink-0 overflow-hidden bg-surface"
              >
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                  <span role="status" className="mr-auto text-sm font-medium">{count} selected</span>
                  <Button size="sm" variant="ghost" onClick={inbox.handleCancelSelectionMode}>Cancel</Button>
                  <Button size="sm" variant="secondary" onClick={inbox.toggleSelectAllMessages}>{count === inbox.messages.length ? 'Unselect all' : 'Select all'}</Button>
                  <Button size="sm" variant="danger" icon={Trash2} disabled={!count} onClick={inbox.promptDeleteSelectedMessages}>Delete</Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        {inbox.isSearchOpen ? <MessageSearch inbox={inbox} /> : null}
      </div>

      {context ? (
        <MenuPanel
          at={context.at}
          label={context.message ? 'Message actions' : 'Chat actions'}
          items={context.message ? messageActions(inbox, context.message, setToast) : conversationActions(inbox, chat)}
          onClose={() => setContext(null)}
        />
      ) : null}
    </section>
  )
}

export default Conversation
