import { displayName } from '../../lib/contact'

export const extractList = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.chats)) return payload.chats
  if (Array.isArray(payload?.results)) return payload.results
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.messages)) return payload.messages
  if (Array.isArray(payload?.data?.chats)) return payload.data.chats
  if (Array.isArray(payload?.data?.results)) return payload.data.results
  if (Array.isArray(payload?.data?.items)) return payload.data.items
  if (Array.isArray(payload?.data?.messages)) return payload.data.messages
  return []
}

const normalizeDate = (value) => {
  if (!value) return ''

  const numericValue = Number(value)
  if (Number.isFinite(numericValue) && String(value).trim() !== '') {
    const date = new Date(numericValue < 1000000000000 ? numericValue * 1000 : numericValue)
    return Number.isNaN(date.getTime()) ? '' : date.toISOString()
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

export const normalizeChat = (chat = {}) => ({
  jid: chat.jid || chat.chatId || chat.id || chat._id || '',
  name: displayName(chat.name || chat.pushName || chat.displayName || chat.title, chat.jid || chat.chatId),
  avatar: chat.avatar || chat.profilePicUrl || chat.picture || chat.image || '',
  isMonitored: Boolean(chat.is_monitored ?? chat.isMonitored ?? chat.monitored),
  createdAt: normalizeDate(chat.created_at || chat.createdAt || chat.updated_at || chat.updatedAt),
})

const getCurrentUserTokens = () => {
  const tokens = new Set()
  try {
    const saved = localStorage.getItem('currentUser')
    if (saved) {
      const user = JSON.parse(saved)
      const fullName = String(user?.fullName || user?.name || user?.username || '').toLowerCase().trim()
      const email = String(user?.email || '').toLowerCase().trim()
      const emailPrefix = email.split('@')[0]

      if (fullName) {
        tokens.add(fullName)
        fullName.split(/\s+/).forEach(part => {
          if (part.length >= 3 && part !== 'user' && part !== 'standard' && part !== 'admin') {
            tokens.add(part)
          }
        })
      }
      if (emailPrefix && emailPrefix.length >= 3) {
        tokens.add(emailPrefix)
      }
    }
  } catch { /* storage unavailable */ }
  return tokens
}

export const normalizeMessage = (message = {}, index) => {
  const id = typeof message.id === 'object'
    ? message.id?._serialized || message.id?.id
    : message.id

  const body = message.body
    || message.text
    || message.message
    || message.content
    || message.caption
    || message._data?.body
    || ''

  const from = message.from || message.author || message.sender || message._data?.from || ''
  const to = message.to || message.recipient || message._data?.to || ''
  const senderName = message.senderName || message.sender || message.notifyName || message.pushName || message._data?.notifyName || from || 'Unknown sender'

  const explicitFromMe = message.fromMe ?? message.from_me ?? message.isFromMe ?? message.id?.fromMe ?? message.key?.fromMe

  const userTokens = getCurrentUserTokens()
  const cleanSender = String(senderName || '').toLowerCase().trim()

  let fromMe = false

  if (explicitFromMe === true || explicitFromMe === 'true') {
    fromMe = true
  } else if (typeof id === 'string' && id.startsWith('true_')) {
    fromMe = true
  } else if (cleanSender === 'you' || cleanSender === 'me' || cleanSender === 'self') {
    fromMe = true
  } else if (userTokens.size > 0 && cleanSender) {
    for (const token of userTokens) {
      if (cleanSender.includes(token) || token.includes(cleanSender)) {
        fromMe = true
        break
      }
    }
  }

  // Priority: WhatsApp `timestamp` (actual message time) → then DB `created_at`
  // `created_at` is DB insertion time which can be wrong if messages arrive out-of-order
  const msgTimestamp = normalizeDate(message.timestamp || message.t || message.created_at || message.createdAt)
  const dbCreatedAt = normalizeDate(message.created_at || message.createdAt)

  return {
    id: id || `${from || to || 'message'}-${message.timestamp || index}`,
    body: String(body || ''),
    from,
    to,
    senderName: displayName(senderName, from),
    type: message.type || message.messageType || message._data?.type || 'message',
    fromMe,
    createdAt: msgTimestamp || dbCreatedAt, // display timestamp
    msgTimestamp, // raw WhatsApp timestamp for sorting
    dbCreatedAt, // DB insertion time (fallback)
  }
}

export const formatDateTime = (value) => {
  if (!value) return 'No timestamp'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'No timestamp'

  return date.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const formatTimeOnly = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
