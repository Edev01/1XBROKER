import { extractWhatsAppHealth, needsWhatsAppRelink } from '../../api'
import { Button, ConfirmDialog, Notice } from '../../components/ui'
import { cn } from '../../lib/cn'
import ChatList from './ChatList'
import Conversation from './Conversation'
import { useInbox } from './useInbox'

/** Two-pane inbox. On phones it shows either the chats or the open conversation. */
const MessagesPage = ({ setToast, onGoToConnect }) => {
  const inbox = useInbox({ setToast })
  const { confirmModal, showMobileMessages } = inbox
  const showConversation = showMobileMessages && inbox.selectedChat

  return (
    <div className="page-enter flex h-full min-h-0 flex-col">
      {needsWhatsAppRelink(inbox.scrapeHealthDetails) ? (
        <Notice
          tone="warning"
          title="New messages may not be saving"
          className="m-4"
          action={<Button size="sm" onClick={onGoToConnect}>Relink WhatsApp</Button>}
        >
          {extractWhatsAppHealth(inbox.scrapeHealthDetails).message || 'WhatsApp is linked, but new messages are not arriving. Relink it to fix this.'}
        </Notice>
      ) : null}
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 md:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
        <ChatList inbox={inbox} className={cn('md:flex', showConversation ? 'hidden' : 'flex')} />
        <Conversation inbox={inbox} setToast={setToast} className={cn('md:flex', showConversation ? 'flex' : 'hidden')} />
      </div>
      <ConfirmDialog
        open={confirmModal.isOpen}
        danger
        title={confirmModal.title}
        description={confirmModal.message}
        confirmLabel={confirmModal.confirmText}
        loading={confirmModal.isLoading}
        onConfirm={confirmModal.onConfirm}
        onCancel={inbox.closeConfirmModal}
      />
    </div>
  )
}

export default MessagesPage
