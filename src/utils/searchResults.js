/** Turns search API responses into the property shape used by cards and the details dialog. */

const cleanText = (value) => {
  if (value == null) return ''
  const text = String(value).trim()
  if (!text || /^(?:null|undefined|nan|n\/a|na)$/i.test(text)) return ''
  return text
}

const listingTitle = (size, subType, propertyType) => (
  [cleanText(size), cleanText(subType) || cleanText(propertyType)].filter(Boolean).join(' ') || 'Property Listing'
)

export const parsePropertyPrice = (priceStr, priceVal, rawMessage = '') => {
 // 1. Try parsing priceStr if available
 if (typeof priceStr === 'string' && priceStr.trim()) {
 const s = priceStr.toLowerCase().replace(/,/g, '').trim()

 // 1a. Check for combined Crore and Lakh e.g. "15 Crore 50 Lakh", "15 Cr 50 Lac"
 const crLakhMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|cror)\s*(?:and)?\s*(\d+(?:\.\d+)?)\s*(?:lac|lakh|lacs)/i)
 if (crLakhMatch) {
 return Math.round(parseFloat(crLakhMatch[1]) * 10000000 + parseFloat(crLakhMatch[2]) * 100000)
 }

 // 1b. Check for Crore e.g. "1.8 Cr", "4.50 cror", "16 crore", "15C"
 const crMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|cror|c\b)/i)
 if (crMatch) {
 return Math.round(parseFloat(crMatch[1]) * 10000000)
 }

 // 1c. Check for Lac / Lakh e.g. "85 Lac", "1.5 Lac", "3.50 Lac"
 const lacMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:lac|lakh|lacs|l\b)/i)
 if (lacMatch) {
 return Math.round(parseFloat(lacMatch[1]) * 100000)
 }

 // 1d. Check for thousand / K e.g. "500k", "500 thousand"
 const kMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:k|thousand|hazar)\b/i)
 if (kMatch) {
 return Math.round(parseFloat(kMatch[1]) * 1000)
 }

 // 1e. Check for explicit numbers like "45000", "325000"
 const numMatch = s.match(/(\d+(?:\.\d+)?)/)
 if (numMatch) {
 const num = parseFloat(numMatch[1])
 if (num > 0) return num
 }
 }

 // 2. Check rawMessage if priceStr is empty/missing
 if (typeof rawMessage === 'string' && rawMessage.trim()) {
 const raw = rawMessage.toLowerCase().replace(/,/g, '')

 // Check demand / price in raw message
 const demandMatch = raw.match(/(?:demand|price|de|dem|pkr|rs\.?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(cr|crore|cror|lac|lakh|lacs|c|l|k|thousand)?/i)
 if (demandMatch) {
 const val = parseFloat(demandMatch[1])
 const unit = (demandMatch[2] || '').toLowerCase()
 if (unit.startsWith('cr') || unit === 'c') return Math.round(val * 10000000)
 if (unit.startsWith('lac') || unit.startsWith('lakh') || unit === 'l') return Math.round(val * 100000)
 if (unit.startsWith('k') || unit.startsWith('thous')) return Math.round(val * 1000)
 if (val >= 1000) return val
 if (val > 0 && val < 100) {
 return Math.round(val * 10000000)
 }
 }
 }

 // 3. Fallback to priceVal if it's a valid positive number
 if (typeof priceVal === 'number' && !isNaN(priceVal) && priceVal > 0) {
 return priceVal
 }

 return null
}

function placeTagLabel(item) {
  const tags = item.place_tags || item.placeTags
  if (Array.isArray(tags)) {
    const tag = tags.find((t) => String(t || '').trim())
    if (tag) return String(tag).trim()
  }
  if (item.phase != null && String(item.phase).trim() !== '') return `Phase ${item.phase}`
  return ''
}

// 🔄 Map backend property filter response to normalized property object
export const normalizeFilterProperty = (item, index) => {
 const purposeMap = { SALE: 'Buy', RENT: 'Rent', BUY: 'Buy' }
 const rawPurpose = String(item.purpose || item.transaction_type || '').toUpperCase()
 const purpose = purposeMap[rawPurpose] || item.purpose || 'Buy'

 const propertyType = String(item.property_type || item.propertyType || item.type || '')
 .split(' ')
 .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
 .join(' ')

 const location = [
 item.area,
 item.vicinity,
 item.location,
 item.area_name,
 item.areaName,
 ].filter(Boolean).join(', ')

 const parsedPrice = parsePropertyPrice(
 item.price || item.price_formatted || item.priceFormatted,
 item.price_value || item.priceValue || item.price,
 item.raw_message || item.description || item.message
 )

 return {
 id: item.id || item._id || item.message_id || index,
 title: cleanText(item.title) || cleanText(item.summary) || listingTitle(item.size || item.area_size, item.propertySubType || item.property_sub_type, propertyType),
 price: parsedPrice ?? item.parsedPricePKR ?? null,
 priceFormatted: cleanText(item.price || item.price_formatted || item.priceFormatted),
 area: item.parsedAreaInTargetUnit || item.size_value || item.area_size || item.area || 0,
 areaUnit: item.targetAreaUnit || item.size_unit || item.area_unit || item.areaUnit || 'Sq. Ft.',
 type: cleanText(propertyType) || cleanText(item.propertyType) || 'House',
 subType: cleanText(item.propertySubType || item.property_sub_type),
 purpose,
 city: item.city || '',
 location: item.location || location || item.city || placeTagLabel(item) || 'Unknown',
 areaName: item.area || item.area_name || '',
 vicinity: item.vicinity || '',
 currency: 'PKR',
 phone: item.contactNumber || item.contact_number || item.phone || '',
 scrapedFrom: item.chatName || item.chat_name || item.groupName || item.group_name || 'WhatsApp Property Search',
 chatName: item.chatName || item.chat_name || item.groupName || item.group_name || '',
 chatJid: item.chatJid || item.chat_jid || '',
 scrapedAt: item.createdAt || item.created_at || new Date().toISOString(),
 description: item.rawMessage || item.raw_message || item.description || item.message || '',
 summary: item.summary || '',
 sentiment: item.sentiment || '',
 intent: item.intent || '',
 category: item.category || '',
 status: item.propertyStatus || item.property_status || item.status || 'AVAILABLE',
 placeTags: Array.isArray(item.place_tags || item.placeTags) ? (item.place_tags || item.placeTags) : [],
 listingKind: item.listing_kind || item.listingKind || '',
 listingExcerpt: item.listing_excerpt || item.listingExcerpt || '',
 priceFlagged: Boolean(item.price_flagged),
 similarityScore: item.similarity_score,
 seqInChat: item.seqInChat ?? item.seq_in_chat ?? null,
 whatsappMessageId: item.whatsappMessageId || item.whatsapp_message_id || item.message_id || item.messageId || null,
 isFavourite: Boolean(item.isFavourite ?? item.is_favourite),
 comments: Array.isArray(item.comments) ? item.comments : [],
 }
}

// 🔄 Extract listing array from ML dashboard-search response
export const parseMLSearchResults = (response) => {
 if (!response) return []
 if (Array.isArray(response.results)) return response.results
 if (Array.isArray(response?.data?.results)) return response.data.results
 if (Array.isArray(response.data)) return response.data
 if (Array.isArray(response.properties)) return response.properties
 return []
}

// 🔄 Map ML API response item to normalized property object
export const normalizeMLResult = (item, index) => {
 const purposeMap = { SALE: 'Buy', RENT: 'Rent', BUY: 'Buy' }
 const rawPurpose = (item.purpose || '').toUpperCase()
 const purpose = purposeMap[rawPurpose] || item.purpose || 'Buy'

 const propertyType = (item.property_type || '')
 .split(' ')
 .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
 .join(' ')

 const location = [item.area, item.vicinity].filter(Boolean).join(', ')
 const parsedPrice = parsePropertyPrice(item.price, item.price_value, item.raw_message)

 return {
 id: item.listing_id || item.id || `${item.message_id || 'msg'}-${item.listing_index ?? index}`,
 title: listingTitle(item.size, item.property_sub_type, propertyType),
 price: parsedPrice,
 priceFormatted: cleanText(item.price),
 area: item.size_value || 0,
 areaUnit: item.size_unit || 'Sq. Ft.',
 type: cleanText(propertyType) || 'House',
 subType: cleanText(item.property_sub_type),
 purpose,
 city: item.city || '',
 location: location || item.city || placeTagLabel(item) || 'Unknown',
 areaName: item.area || '',
 vicinity: item.vicinity || '',
 currency: 'PKR',
 phone: item.contact_number || '',
 scrapedFrom: item.chat_name || item.chatName || item.group_name || item.groupName || 'WhatsApp AI Search',
 chatName: item.chat_name || item.chatName || item.group_name || item.groupName || '',
 chatJid: item.chat_jid || item.chatJid || '',
 scrapedAt: item.created_at || new Date().toISOString(),
 description: item.raw_message || '',
 summary: item.summary || '',
 sentiment: item.sentiment || '',
 intent: item.intent || '',
 category: item.category || '',
 status: item.property_status || item.propertyStatus || item.status || item.listing_status || item.listingStatus || 'AVAILABLE',
 placeTags: Array.isArray(item.place_tags || item.placeTags) ? (item.place_tags || item.placeTags) : [],
 listingKind: item.listing_kind || item.listingKind || '',
 listingExcerpt: item.listing_excerpt || item.listingExcerpt || '',
 priceFlagged: Boolean(item.price_flagged),
 similarityScore: item.similarity_score,
 seqInChat: item.seqInChat ?? item.seq_in_chat ?? null,
 whatsappMessageId: item.whatsappMessageId || item.whatsapp_message_id || item.message_id || item.messageId || null,
 isFavourite: Boolean(item.isFavourite ?? item.is_favourite),
 comments: Array.isArray(item.comments) ? item.comments : [],
 }
}
