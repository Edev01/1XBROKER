import { useState } from 'react'
import { UsersRound } from 'lucide-react'

const BOX = 'flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-500/40 dark:text-brand-100'

const ChatAvatar = ({ chat }) => {
  const [failed, setFailed] = useState(false)
  if (chat.avatar && !failed) {
    return <img src={chat.avatar} alt="" onError={() => setFailed(true)} className="size-10 shrink-0 rounded-full bg-sunken object-cover" />
  }
  const initial = chat.name.trim().charAt(0).toUpperCase()
  return <span className={BOX} aria-hidden="true">{/[\p{L}\p{N}]/u.test(initial) ? initial : <UsersRound className="size-5" />}</span>
}

export default ChatAvatar
