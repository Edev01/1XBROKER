/** Turns a WhatsApp account ID into something a person recognises. */
export const contactLabel = (id) => {
  const text = String(id || '')
  if (!text.includes('@')) return text
  const [local, domain] = text.split('@')
  if (domain === 'g.us') return 'WhatsApp group'
  const digits = local.split(':')[0]
  if (/^(c\.us|s\.whatsapp\.net)$/.test(domain) && /^\d{7,15}$/.test(digits)) return `+${digits}`
  return 'WhatsApp contact'
}

/** A chat or sender name, unless the server only had the account ID to offer. */
export const displayName = (name, id) => {
  const text = String(name || '').trim()
  return !text || /^[\w.:-]+@(g\.us|c\.us|lid|s\.whatsapp\.net|broadcast|newsletter)$/.test(text)
    ? contactLabel(text || id) || 'Unknown'
    : text
}
