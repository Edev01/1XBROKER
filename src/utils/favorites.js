import { cleanText } from './propertyFormat'

/**
 * Map favourites / search API cards into the UI property shape.
 * Favourites are stored on the backend (per-user) — no localStorage.
 */

function placeTagLabel(item) {
  const tags = item.place_tags || item.placeTags
  if (Array.isArray(tags)) {
    const tag = tags.find((t) => String(t || '').trim())
    if (tag) return String(tag).trim()
  }
  if (item.phase != null && String(item.phase).trim() !== '') return `Phase ${item.phase}`
  return ''
}

export const mapApiPropertyCard = (item, index = 0) => {
  if (!item || typeof item !== 'object') return null

  const purposeMap = { SALE: 'Buy', RENT: 'Rent', BUY: 'Buy' }
  const rawPurpose = String(item.purpose || item.transaction_type || '').toUpperCase()
  const purpose = purposeMap[rawPurpose] || item.purpose || 'Buy'

  const propertyType = String(item.property_type || item.propertyType || item.type || '')
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')

  const location = [
    item.area,
    item.vicinity,
    item.location,
    item.area_name,
    item.areaName,
  ]
    .filter(Boolean)
    .join(', ')

  const comments = Array.isArray(item.comments) ? item.comments : []

  return {
    id: item.id || item.listing_id || item._id || item.message_id || index,
    title:
      cleanText(item.title) ||
      cleanText(item.summary) ||
      [cleanText(item.size || item.area_size), cleanText(item.propertySubType || item.property_sub_type) || cleanText(propertyType)].filter(Boolean).join(' ') ||
      'Property Listing',
    price: item.parsedPricePKR ?? item.price_value ?? item.priceValue ?? null,
    priceFormatted: cleanText(item.price || item.price_formatted || item.priceFormatted),
    area: item.parsedAreaInTargetUnit || item.size_value || item.area_size || item.area || 0,
    areaUnit: item.targetAreaUnit || item.size_unit || item.area_unit || item.areaUnit || 'Sq. Ft.',
    type: propertyType || item.propertyType || 'House',
    subType: item.propertySubType || item.property_sub_type || '',
    purpose,
    city: item.city || '',
    location: item.location || location || item.city || placeTagLabel(item) || 'Unknown',
    areaName: item.area || item.area_name || '',
    vicinity: item.vicinity || '',
    currency: 'PKR',
    phone: item.contactNumber || item.contact_number || item.phone || '',
    chatName: item.chatName || item.chat_name || item.groupName || item.group_name || '',
    scrapedFrom: item.chatName || item.chat_name || item.groupName || item.group_name || 'WhatsApp Property Search',
    scrapedAt: item.createdAt || item.created_at || item.favouritedAt || item.favourited_at || new Date().toISOString(),
    description: item.rawMessage || item.raw_message || item.description || item.message || '',
    summary: item.summary || '',
    sentiment: item.sentiment || '',
    intent: item.intent || '',
    category: item.category || '',
    status: item.propertyStatus || item.property_status || item.status || 'AVAILABLE',
    seqInChat: item.seqInChat ?? item.seq_in_chat ?? null,
    whatsappMessageId: item.whatsappMessageId || item.whatsapp_message_id || item.message_id || item.messageId || null,
    isFavourite: Boolean(item.isFavourite ?? item.is_favourite),
    comments,
    favouriteId: item.favouriteId ?? item.favourite_id ?? null,
    favouritedAt: item.favouritedAt ?? item.favourited_at ?? null,
  }
}
