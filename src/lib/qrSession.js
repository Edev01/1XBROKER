import { qrApi } from '../api'

/**
 * The server needs time to start WhatsApp before it can send a code, and giving the session back
 * makes it start over. So the session is kept for a while after the person leaves the page.
 */
const KEEP_MS = 2 * 60 * 1000
let heldBy = null
let timer = null

/** Asks for a session unless this person already has one. Returns the server's complaint, or ''. */
export const openQrSession = async (userId) => {
  clearTimeout(timer)
  if (heldBy === userId) return ''
  heldBy = userId
  const result = await qrApi.claimSession({ userId })
  if (!result?.failed) return ''
  if (heldBy === userId) heldBy = null
  return result.message || 'The session could not be started.'
}

const giveBack = (keepalive = false) => {
  clearTimeout(timer)
  if (!heldBy) return
  qrApi.releaseSession({ userId: heldBy, keepalive })
  heldBy = null
}

export const leaveQrSession = () => {
  clearTimeout(timer)
  timer = setTimeout(giveBack, KEEP_MS)
}

/** WhatsApp was linked, or the person signed out: there is nothing left to give back. */
export const forgetQrSession = () => {
  clearTimeout(timer)
  heldBy = null
}

window.addEventListener('pagehide', () => giveBack(true))
