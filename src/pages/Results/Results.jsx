import { useLocation, useNavigate } from 'react-router-dom'
import { useState, useEffect, useLayoutEffect, useMemo, useRef, memo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import PropertyFilters, { DEFAULT_FILTERS } from '../../components/PropertyFilters/PropertyFilters'
import { CardSkeleton } from '../../components/Skeleton/Skeleton'
import Sidebar from '../../components/Sidebar/Sidebar'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import propsyncLogo from '../../assets/propsync-logo.png'
import CustomDropdown from '../../components/ui/CustomDropdown'
import { mlSearchApi, normalizeApi, propertyApi, PROPERTY_STATUS_ENUM, favoritesApi, propertyFeedbackApi, propertyCommentsApi } from '../../api'
import { mapApiPropertyCard } from '../../utils/favorites'
import {
  mergeFavouritesIntoResults,
  publishPropertyPatch,
  subscribePropertySync,
  syncPropertiesFromApi,
} from '../../utils/propertySync'

const ITEMS_PER_PAGE = 20

const USER_NAV = [
 { id: 'search', label: 'Search Properties', icon: 'home' },
 { id: 'connect', label: 'WhatsApp Connect', icon: 'qr' },
 { id: 'scrapedChats', label: 'Scraped Chats', icon: 'messages' },
 { id: 'saved', label: 'Favorites', icon: 'heart' },
 { id: 'flaggedPrices', label: 'Flagged Prices', icon: 'flag' },
 { id: 'complaints', label: 'Complaints', icon: 'complain' },
 { id: 'resetPassword', label: 'Reset Password', icon: 'key' },
]

// 🧠 Helper to analyze and explain why normalization occurred for search results
const analyzeNormalizationReasons = (rawResults = [], filters = {}, normStatus = null) => {
 const reasons = []

 // 1. Price Normalization & Currency Conversion
 const priceNormalizedItems = rawResults.filter(r => {
 const rawP = String(r.price || r.raw_message || '').toLowerCase()
 return rawP.includes('cr') || rawP.includes('crore') || rawP.includes('lac') || rawP.includes('lakh') || rawP.includes('k') || rawP.includes('demand')
 })
 if (priceNormalizedItems.length > 0) {
 reasons.push({
 category: 'Price & Demand Normalization',
 icon: '💰',
 badge: `${priceNormalizedItems.length} listings`,
 description: 'Extracted numeric PKR values from Pakistani real estate terms (e.g., Crore, Lac, Lakh, K, Demand, PKR/Rs).',
 examples: ['"1.8 Cr" → PKR 18,000,000', '"85 Lac" → PKR 8,500,000', '"500k" → PKR 500,000'],
 })
 }

 // 2. Intent & Purpose Classification
 if (filters.purpose && filters.purpose !== 'All') {
 reasons.push({
 category: 'Intent & Transaction Classification',
 icon: '🎯',
 badge: `Intent: ${filters.purpose}`,
 description: `Classified unstructured WhatsApp chat intents into distinct purpose categories ("${filters.purpose}").`,
 examples: ['"For Sale / Available" → Buy', '"Rent pe chahiye / Available for Rent" → Rent'],
 })
 }

 // 3. Location, Vicinity & Area Extraction
 const locationItems = rawResults.filter(r => r.area || r.vicinity || r.city)
 if (locationItems.length > 0 || filters.location || filters.city) {
 reasons.push({
 category: 'Location & Vicinity Extraction',
 icon: '📍',
 badge: `${locationItems.length} locations mapped`,
 description: 'Extracted sector, phase, block, and city information from noisy WhatsApp text.',
 examples: [filters.city && filters.city !== 'All Cities' ? `Filtered by City: ${filters.city}` : 'Mapped City & Sector', filters.location ? `Matched location query: "${filters.location}"` : 'Extracted Vicinity & Block'],
 })
 }

 // 4. Property Sub-Type & Size Standardizing
 const sizeItems = rawResults.filter(r => r.size_value || r.size_unit || r.property_sub_type || r.property_type)
 if (sizeItems.length > 0 || (filters.propertyType && filters.propertyType !== 'All')) {
 reasons.push({
 category: 'Property Type & Size Standardization',
 icon: '📐',
 badge: `${sizeItems.length} standardized`,
 description: 'Normalized Pakistani unit standards (Sq Ft, Sq Yards, Kanal) and standardized property sub-types.',
 examples: ['"1200 Sq Ft Flat" → 1200 Sq. Ft. (Residential)', '"1 Kanal Plot" → 1 Kanal (Plot/Land)'],
 })
 }

 // 5. Typo-Tolerance & Roman Urdu NLP
 const hasQuery = (filters.query || filters.location || '').trim()
 reasons.push({
 category: 'Roman Urdu & Typo-Tolerance NLP',
 icon: '🤖',
 badge: hasQuery ? 'Active for Query' : 'Active Pipeline',
 description: 'Processed Pakistani real estate abbreviations, phonetic Roman Urdu spelling variations, and keyword synonyms.',
 examples: ['"dem", "dmd", "prc" → Price', '"flt", "apprt" → Flat/Apartment', '"ghr", "makan" → House'],
 })

 // 6. Backend Normalization Service Status
 if (normStatus) {
 const isOk = normStatus.status === 'ok' || normStatus.status === 'active' || normStatus.success
 reasons.push({
 category: 'Backend /api/normalize/status Service',
 icon: isOk ? '⚡' : 'ℹ️',
 badge: normStatus.status || (isOk ? 'Operational' : 'Active'),
 description: normStatus.message || (isOk ? 'AI Normalization service is healthy and actively serving requests.' : 'AI Normalization endpoint queried.'),
 examples: [`Response Status: ${normStatus.status || '200 OK'}`],
 })
 }

 return reasons
}

// 💰 Robust helper to parse and normalize property prices from Pakistani WhatsApp messages
const parsePropertyPrice = (priceStr, priceVal, rawMessage = '') => {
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

const PRICE_UNIT_PATTERN = 'crores|crore|cror|cr|lakh|lakhs|lacs|lac|thousand|hazar|k|c|l'

const convertPriceAmount = (amount, unit = '') => {
 const value = parseFloat(amount)
 if (!Number.isFinite(value) || value <= 0) return null

 const normalizedUnit = unit.toLowerCase()
 if (['crores', 'crore', 'cror', 'cr', 'c'].includes(normalizedUnit)) {
 return Math.round(value * 10000000)
 }
 if (['lakh', 'lakhs', 'lacs', 'lac', 'l'].includes(normalizedUnit)) {
 return Math.round(value * 100000)
 }
 if (['thousand', 'hazar', 'k'].includes(normalizedUnit)) {
 return Math.round(value * 1000)
 }

 if (value >= 1000) return value
 if (value < 10) return Math.round(value * 10000000)
 return Math.round(value * 100000)
}

const parsePriceSearch = (input = '') => {
 const text = input.toLowerCase().replace(/,/g, '').replace(/[–—]/g, '-').trim()
 if (!text) return null

 const rangeRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${PRICE_UNIT_PATTERN})?\\s*(?:-|to|se)\\s*(\\d+(?:\\.\\d+)?)\\s*(${PRICE_UNIT_PATTERN})?`, 'i')
 const rangeMatch = text.match(rangeRegex)

 if (rangeMatch) {
 const unit = rangeMatch[2] || rangeMatch[4] || ''
 const min = convertPriceAmount(rangeMatch[1], unit)
 const max = convertPriceAmount(rangeMatch[3], rangeMatch[4] || unit)

 if (min && max) {
 return {
 type: 'range',
 min: Math.min(min, max),
 max: Math.max(min, max),
 }
 }
 }

 const amountRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${PRICE_UNIT_PATTERN})?`, 'i')
 const amountMatch = text.match(amountRegex)
 if (!amountMatch) return null

 const amount = convertPriceAmount(amountMatch[1], amountMatch[2] || '')
 if (!amount) return null

 const hasMaxIntent = /(^|\b)(under|below|less than|upto|up to|max|maximum|within|budget|tak|andar|kam)(\b|$)|<=|</i.test(text)
 const hasMinIntent = /(^|\b)(above|over|more than|greater than|min|minimum|from|zyada)(\b|$)|>=|>/i.test(text)

 if (hasMaxIntent) {
 return { type: 'max', min: null, max: amount }
 }

 if (hasMinIntent) {
 return { type: 'min', min: amount, max: null }
 }

 const tolerance = Math.max(amount * 0.05, amount >= 100000 ? 100000 : 5000)
 return {
 type: 'exact',
 min: Math.max(0, amount - tolerance),
 max: amount + tolerance,
 exact: amount,
 }
}

const getPropertyPriceBounds = (property) => {
 const formatted = String(property.priceFormatted || '').toLowerCase().replace(/,/g, '').replace(/[–—]/g, '-')
 const rangeRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${PRICE_UNIT_PATTERN})?\\s*(?:-|to|se)\\s*(\\d+(?:\\.\\d+)?)\\s*(${PRICE_UNIT_PATTERN})?`, 'i')
 const rangeMatch = formatted.match(rangeRegex)

 if (rangeMatch) {
 const unit = rangeMatch[2] || rangeMatch[4] || ''
 const min = convertPriceAmount(rangeMatch[1], unit)
 const max = convertPriceAmount(rangeMatch[3], rangeMatch[4] || unit)

 if (min && max) {
 return {
 min: Math.min(min, max),
 max: Math.max(min, max),
 }
 }
 }

 if (property.price !== null && property.price !== undefined && !isNaN(property.price) && property.price > 0) {
 return { min: property.price, max: property.price }
 }

 const parsed = parsePropertyPrice(property.priceFormatted, property.price, property.description)
 return parsed ? { min: parsed, max: parsed } : null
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
const normalizeFilterProperty = (item, index) => {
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
 title: item.title || item.summary || `${item.size || item.area_size || ''} ${item.propertySubType || item.property_sub_type || propertyType}`.trim() || 'Property Listing',
 price: parsedPrice ?? item.parsedPricePKR ?? null,
 priceFormatted: item.price || item.price_formatted || item.priceFormatted || '',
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
 scrapedFrom: item.chatName || item.chat_name || 'WhatsApp Property Search',
 chatName: item.chatName || item.chat_name || '',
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
const parseMLSearchResults = (response) => {
 if (!response) return []
 if (Array.isArray(response.results)) return response.results
 if (Array.isArray(response?.data?.results)) return response.data.results
 if (Array.isArray(response.data)) return response.data
 if (Array.isArray(response.properties)) return response.properties
 return []
}

// 🔄 Map ML API response item to normalized property object
const normalizeMLResult = (item, index) => {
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
 title: `${item.size || ''} ${item.property_sub_type || propertyType}`.trim() || 'Property Listing',
 price: parsedPrice,
 priceFormatted: item.price || '',
 area: item.size_value || 0,
 areaUnit: item.size_unit || 'Sq. Ft.',
 type: propertyType || 'House',
 subType: item.property_sub_type || '',
 purpose,
 city: item.city || '',
 location: location || item.city || placeTagLabel(item) || 'Unknown',
 areaName: item.area || '',
 vicinity: item.vicinity || '',
 currency: 'PKR',
 phone: item.contact_number || '',
 scrapedFrom: item.chat_name || item.chatName || 'WhatsApp AI Search',
 chatName: item.chat_name || item.chatName || '',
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

const formatPrice = (price, purpose, priceFormatted, asBudget = false) => {
 let label = ''
 if (priceFormatted && String(priceFormatted).trim()) {
  label = String(priceFormatted).trim()
 } else if (price === null || price === undefined || isNaN(price) || price <= 0) {
  label = 'Price on Call'
 } else if (purpose === 'Rent') {
  label = `PKR ${price.toLocaleString()}/mo`
 } else if (price >= 10000000) {
  label = `PKR ${(price / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`
 } else if (price >= 100000) {
  label = `PKR ${(price / 100000).toFixed(0)} Lac`
 } else {
  label = `PKR ${price.toLocaleString()}`
 }
 label = label.replace(/^@\s*/, '').trim()
 if (!asBudget) return label
 if (!label || /on\s+call/i.test(label)) return 'Budget on Call'
 const amount = label
  .replace(/^(budget|demand|price|pkr)\s+/i, '')
  .replace(/^@\s*/, '')
  .trim()
 if (!amount) return 'Budget on Call'
 return `Budget ${amount}`
}

const formatDate = iso => {
 if (!iso) return ''
 try {
 return new Date(iso).toLocaleDateString('en-PK', {
 day: '2-digit',
 month: 'short',
 hour: '2-digit',
 minute: '2-digit',
 })
 } catch {
 return iso
 }
}

const SORT_OPTIONS = [
 'Newest First',
 'Oldest First',
 'Price: Low to High',
 'Price: High to Low',
 'Title: A to Z',
 'Title: Z to A',
]

const STATUS_FILTER_OPTIONS = ['ALL', ...PROPERTY_STATUS_ENUM]

const formatStatusFilterLabel = (status) => {
 if (!status || String(status).toUpperCase() === 'ALL') return 'All'
 return String(status)
  .toLowerCase()
  .replace(/_/g, ' ')
  .replace(/\b\w/g, (l) => l.toUpperCase())
}

const sortResults = (list, sortBy) => {
 const items = [...list]
 switch (sortBy) {
 case 'Oldest First':
 return items.sort((a, b) => new Date(a.scrapedAt) - new Date(b.scrapedAt))
 case 'Price: Low to High':
 return items.sort((a, b) => (a.price || 0) - (b.price || 0))
 case 'Price: High to Low':
 return items.sort((a, b) => (b.price || 0) - (a.price || 0))
 case 'Title: A to Z':
 return items.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
 case 'Title: Z to A':
 return items.sort((a, b) => (b.title || '').localeCompare(a.title || ''))
 default:
 return items.sort((a, b) => new Date(b.scrapedAt) - new Date(a.scrapedAt))
 }
}

const formatListingStatus = (status) => (
 String(status || 'AVAILABLE')
 .toLowerCase()
 .replace(/_/g, ' ')
 .replace(/\b\w/g, (letter) => letter.toUpperCase())
)

const listingStatusClass = (status) => {
 const normalized = String(status || 'AVAILABLE').toUpperCase()
 const styles = {
 AVAILABLE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
 SOLD: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
 RENTED: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
 RESERVED: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
 WITHDRAWN: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
 ON_HOLD: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
 }
 return styles[normalized] || styles.AVAILABLE
}

const PropertyStatusSelect = ({ value, options, disabled, onChange, className = '' }) => (
 <div
 onClick={(event) => event.stopPropagation()}
 onMouseDown={(event) => event.stopPropagation()}
 className={className}
 >
 <CustomDropdown
 value={value || 'AVAILABLE'}
 options={options}
 disabled={disabled}
 onChange={onChange}
 formatOption={formatListingStatus}
 placeholder="Status"
 minMenuWidth={150}
 className="w-auto min-w-[7.5rem] [&>button]:h-8 [&>button]:rounded-lg [&>button]:px-2.5 [&>button]:text-[10px] [&>button]:font-bold"
 />
 </div>
)
const SOLD_RIBBON_TEXT = 'Sold · Sold · Sold · Sold · Sold · Sold · '

const PropertyCard = memo(({ p, onSelect, favorited = false, onToggleFavorite, asBudget = false }) => {
 const status = String(p.status || '').toUpperCase()
 const isSold = status === 'SOLD'
 const isOnHold = status === 'ON_HOLD'

 return (
 <div
 onClick={() => onSelect(p)}
 className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-ps bg-ps-surface shadow-sm transition-[border-color,box-shadow] hover:border-emerald-300 hover:shadow-md [content-visibility:auto] [contain-intrinsic-size:auto_320px] dark:border-slate-700 dark:hover:border-emerald-600"
 >
 <button
 type="button"
 aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
 onClick={(e) => {
 e.stopPropagation()
 onToggleFavorite?.(p)
 }}
 className={`absolute bottom-3 right-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border shadow-md backdrop-blur-sm transition active:scale-95 ${
 favorited
 ? 'border-rose-200 bg-rose-500 text-white shadow-rose-500/30'
 : 'border-white/80 bg-white/95 text-slate-500 hover:border-rose-200 hover:text-rose-500 dark:border-slate-600 dark:bg-slate-800/95 dark:text-slate-300'
 }`}
 >
 <svg className="h-4 w-4" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
 </svg>
 </button>

 {isSold ? (
 <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-xl [contain:paint]">
 <div className="absolute left-1/2 top-1/2 w-[165%] -translate-x-1/2 -translate-y-1/2 -rotate-[35deg]">
 <div className="overflow-hidden border-y-[3px] border-white/70 bg-red-600/45 py-2 shadow-md">
 <p className="whitespace-nowrap px-3 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-white">
 {SOLD_RIBBON_TEXT}
 </p>
 </div>
 </div>
 </div>
 ) : isOnHold ? (
 <div className="pointer-events-none absolute -right-9 top-4 z-10 w-36 rotate-45 bg-orange-600 py-1 text-center text-[10px] font-bold uppercase tracking-wide text-white shadow-sm dark:bg-orange-600">
 On Hold
 </div>
 ) : (
 <div
 className={`pointer-events-none absolute -right-9 top-4 z-10 w-36 rotate-45 py-1 text-center text-[10px] font-bold uppercase tracking-wide shadow-sm ${
 p.purpose === 'Buy'
 ? 'bg-blue-600 text-white dark:bg-blue-500'
 : 'bg-amber-400 text-amber-950 dark:bg-amber-400 dark:text-amber-950'
 }`}
 >
 For {p.purpose}
 </div>
 )}

 <div className="flex h-24 flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/50">
 {(p.whatsappMessageId !== null && p.whatsappMessageId !== undefined && p.whatsappMessageId !== '') && (
 <span className="absolute left-2 top-2 z-10 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white dark:bg-black/70" title="Scraped message ID">
 ID {p.whatsappMessageId}
 </span>
 )}
 {(p.seqInChat !== null && p.seqInChat !== undefined && p.seqInChat !== '') && (
 <span className="absolute right-2 top-2 z-10 rounded-md bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white dark:bg-black/70" title="Chat sequence">
 #{p.seqInChat}
 </span>
 )}
 <svg className="h-9 w-9 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="m3 11 9-8 9 8M5.5 9.5V21h13V9.5M9.5 21v-6h5v6" />
 </svg>
 <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
 {p.type || p.subType || 'Property'}
 </span>
 </div>

 <div className="flex flex-1 flex-col p-3.5">
 <h3 className="mb-1 line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-emerald-600 dark:text-slate-100 dark:group-hover:text-emerald-400">
 {p.title}
 </h3>
 <p className="mb-1 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
 <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Z" /></svg>
 {p.location}{p.city ? `, ${p.city}` : ''}
 </p>
 {(p.chatName || p.scrapedFrom) && (
 <p className="mb-2 truncate text-[11px] font-medium text-slate-400 dark:text-slate-500" title={p.chatName || p.scrapedFrom}>
 {p.chatName || p.scrapedFrom}
 </p>
 )}
 <p className="mb-2 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
 {formatPrice(p.price, p.purpose, p.priceFormatted, asBudget)}
 </p>
 {/* Area pill hidden on closed cards — subtype (Shop etc.) kept when present */}
 <div className="mb-3 flex flex-wrap gap-1">
 {p.subType && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">{p.subType}</span>}
 </div>
 <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 pr-10 dark:border-slate-700">
 {p.phone ? (
 <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{p.phone}</span>
 ) : (
 <span className="text-xs text-slate-400">No contact</span>
 )}
 <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">View Details</span>
 </div>
 </div>
 </div>
 )
})
PropertyCard.displayName = 'PropertyCard'

const ResultsToolbar = ({
 draftFilters,
 setDraftFilters,
 onSearch,
 onBack,
 onOpenSidebar,
 viewStatus,
 setViewStatus,
 viewSortBy,
 setViewSortBy,
}) => {
 const [searchOpen, setSearchOpen] = useState(false)

 const handleSearch = (filters) => {
 onSearch?.(filters)
 setSearchOpen(false)
 }

 return (
 <div className="border-b border-ps bg-ps-input px-3 pb-3 pt-3 sm:px-5 sm:pt-4">
 <div className="mb-2.5 flex items-center sm:hidden">
 <button
 type="button"
 onClick={onBack}
 className="-ml-1 shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-700/60"
 aria-label="Go back"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 19 3 12m0 0 7-7m-7 7h18" /></svg>
 </button>
 <div className="flex flex-1 justify-center">
 <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 p-1.5 shadow-sm">
 <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
 </div>
 </div>
 <button
 type="button"
 onClick={onOpenSidebar}
 className="-mr-1 shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-700/60"
 aria-label="Open menu"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
 </button>
 </div>

 <div className="mb-2 flex flex-wrap items-center gap-2 sm:mb-0">
 <button
 type="button"
 onClick={onOpenSidebar}
 className="-ml-1 hidden shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-700/60 sm:inline-flex lg:hidden"
 aria-label="Open menu"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
 </button>
 <button
 type="button"
 onClick={onBack}
 className="hidden max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 shadow-sm transition hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:inline-flex"
 >
 <svg className="h-4 w-4 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 19 3 12m0 0 7-7m-7 7h18" /></svg>
 <span className="truncate">Search Results</span>
 </button>

 <div className="ml-auto flex items-center gap-2">
 {searchOpen ? (
 <button
 type="button"
 onClick={() => setSearchOpen(false)}
 className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
 >
 <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
 Hide search
 </button>
 ) : (
 <button
 type="button"
 onClick={() => setSearchOpen(true)}
 className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:from-emerald-600 hover:to-teal-600 sm:text-sm"
 >
 <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>
 Edit search
 </button>
 )}
 </div>
 </div>

 <AnimatePresence initial={false}>
 {searchOpen ? (
 <motion.div
 key="edit-search-panel"
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: 'auto' }}
 exit={{ opacity: 0, height: 0 }}
 transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.85 }}
 className="overflow-hidden"
 >
 <div className="mx-auto w-full max-w-5xl pt-3">
 <PropertyFilters
 variant="results"
 filters={draftFilters}
 setFilters={setDraftFilters}
 onSearch={handleSearch}
 />
 </div>
 </motion.div>
 ) : (
 <motion.div
 key="quick-filters-bar"
 initial={{ opacity: 0, y: -6 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -6 }}
 transition={{ duration: 0.2 }}
 className="mx-auto w-full max-w-5xl pt-3"
 >
 <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-end">
 <div className="w-full sm:w-48">
 <CustomDropdown
 label="Sort"
 value={viewSortBy || 'Newest First'}
 options={SORT_OPTIONS}
 onChange={setViewSortBy}
 />
 </div>
 <div className="w-full sm:w-44">
 <CustomDropdown
 label="Status"
 value={viewStatus || 'ALL'}
 options={STATUS_FILTER_OPTIONS}
 formatOption={formatStatusFilterLabel}
 onChange={setViewStatus}
 />
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 )
}

const SEARCH_ANIM_MS = 50

const SearchEngineLoader = () => (
 <motion.div
 initial={{ opacity: 0, y: 8 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, filter: 'blur(4px)' }}
 transition={{ duration: 0.35 }}
 className="flex flex-col items-center justify-center py-24"
 >
 <div className="relative mb-6 flex h-28 w-28 items-center justify-center">
 <motion.span
 className="absolute inset-0 rounded-full border-2 border-emerald-400/50"
 animate={{ scale: [1, 1.4, 1], opacity: [0.55, 0, 0.55] }}
 transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
 />
 <motion.span
 className="absolute inset-3 rounded-full border-2 border-teal-300/60"
 animate={{ scale: [1, 1.28, 1], opacity: [0.45, 0.08, 0.45] }}
 transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
 />
 <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/30">
 <svg className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" />
 </svg>
 </div>
 </div>
 <motion.p
 animate={{ opacity: [0.45, 1, 0.45] }}
 transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
 className="text-sm font-semibold text-slate-600 dark:text-slate-300"
 >
 Searching your WhatsApp listings...
 </motion.p>
 <p className="mt-1 text-xs text-slate-400">Smart engine is parsing prices, locations &amp; property types</p>
 </motion.div>
)

// 💀 Table Skeleton Loading Component
const TableSkeleton = () => (
 <div className="bg-ps-surface rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden animate-pulse">
 <table className="w-full table-fixed text-left text-xs">
 <thead className="bg-ps-page/60 border-b border-slate-200 dark:border-slate-700">
 <tr>
 <th className="px-4 py-3.5 w-[14%] sm:w-[12%]"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-14" /></th>
 <th className="px-4 py-3.5 w-[26%] sm:w-[26%]"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-20" /></th>
 <th className="px-4 py-3.5 w-[18%] sm:w-[18%]"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-16" /></th>
 <th className="px-4 py-3.5 w-[20%] sm:w-[20%]"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-16" /></th>
 <th className="px-4 py-3.5 w-[22%] sm:w-[24%]"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-24" /></th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
 {[...Array(6)].map((_, i) => (
 <tr key={i}>
 <td className="px-4 py-3.5"><div className="h-6 w-16 bg-slate-200 dark:bg-slate-700 rounded-full" /></td>
 <td className="px-4 py-3.5"><div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-24" /></td>
 <td className="px-4 py-3.5"><div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-20" /></td>
 <td className="px-4 py-3.5"><div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-20" /></td>
 <td className="px-4 py-3.5"><div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-lg w-28" /></td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
)

// 📊 Table Component for Row View (table-fixed 100% width, No horizontal scroll!)
const PropertyTable = ({ properties, onSelect, statusOptions, updatingStatusId, onStatusChange }) => (
 <div className="bg-ps-surface rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
 <table className="w-full table-fixed text-left text-xs text-slate-600 dark:text-slate-300">
 <thead className="bg-ps-page/60 text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider border-b border-slate-200 dark:border-slate-700">
 <tr>
 <th scope="col" className="w-[5%] px-3 py-3.5 text-center">#</th>
 <th scope="col" className="w-[11%] px-3 py-3.5">Status</th>
 <th scope="col" className="w-[15%] px-3 py-3.5">Property</th>
 <th scope="col" className="w-[28%] px-3 py-3.5">Location</th>
 <th scope="col" className="w-[19%] px-3 py-3.5">Price</th>
 <th scope="col" className="w-[18%] px-3 py-3.5">Contact Number</th>
 <th scope="col" className="w-[4%] px-2 py-3.5"><span className="sr-only">Actions</span></th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
 {properties.map((p, index) => (
 <tr
 key={p.id}
 onClick={() => onSelect(p)}
 className="hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer group"
 >
 <td className="px-3 py-3.5 text-center font-semibold text-slate-500 dark:text-slate-400">{index + 1}</td>
 <td className="px-3 py-3.5 whitespace-nowrap">
 <PropertyStatusSelect
 value={p.status || 'AVAILABLE'}
 options={statusOptions}
 disabled={updatingStatusId === p.id}
 onChange={(nextStatus) => onStatusChange(p.id, nextStatus)}
 />
 </td>

 <td className="px-3 py-3.5 overflow-hidden">
 <div className="space-y-1">
 <span
 title={p.type || 'Property'}
 className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors block truncate"
 >
 {p.type || 'Property'}
 </span>
 <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${p.purpose === 'Buy' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'}`}>
 For {p.purpose}
 </span>
 </div>
 </td>

 {/* Location: Location and City */}
 <td className="px-3 py-3.5 overflow-hidden whitespace-nowrap">
 <div className="flex items-center gap-1 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
 <svg className="h-3.5 w-3.5 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Z" /></svg>
 <span className="truncate" title={p.location || p.city || 'Unknown'}>
 {p.city && p.location && !p.location.toLowerCase().includes(p.city.toLowerCase())
 ? `${p.location}, ${p.city}`
 : p.location || p.city || 'Unknown'}
 </span>
 </div>
 </td>

 {/* Price */}
 <td className="px-3 py-3.5 whitespace-nowrap overflow-hidden">
 <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm block truncate">
 {formatPrice(p.price, p.purpose, p.priceFormatted)}
 </span>
 </td>

 {/* Contact */}
 <td className="px-3 py-3.5 whitespace-nowrap overflow-hidden">
 {p.phone ? (
 <span className="inline-flex max-w-full items-center gap-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-200">
 <svg className="h-3 w-3 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 4h4l2 5-3 2a14 14 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2C9.7 21 3 14.3 3 6a2 2 0 0 1 2-2Z" /></svg>
 <span className="truncate">{p.phone}</span>
 </span>
 ) : (
 <span className="text-slate-400 text-xs italic">Not provided</span>
 )}
 </td>
 <td className="px-2 py-3.5 text-center">
 <button type="button" onClick={(event) => { event.stopPropagation(); onSelect(p) }} className="rounded-lg p-1 text-base font-black leading-none text-slate-600 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-300 dark:hover:bg-slate-700" aria-label={`View ${p.type || 'property'} details`}>⋯</button>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
)

// 📄 Pagination — status line + pages; optional inline loader while more loads
const Pagination = ({ currentPage, totalPages, totalItems, itemsPerPage, onPageChange, loadingMore = false }) => {
 if (totalPages <= 1 && !loadingMore) return null

 const startItem = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1
 const endItem = Math.min(currentPage * itemsPerPage, totalItems)

 const getPageNumbers = () => {
 const pages = []
 if (totalPages <= 7) {
 for (let i = 1; i <= totalPages; i++) pages.push(i)
 } else {
 if (currentPage <= 4) {
 pages.push(1, 2, 3, 4, 5, '...', totalPages)
 } else if (currentPage >= totalPages - 3) {
 pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages)
 } else {
 pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages)
 }
 }
 return pages
 }

 return (
 <div className="mt-6 flex flex-col items-center gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
 <p className="inline-flex items-center justify-center gap-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
 Page <span className="font-bold text-slate-800 dark:text-slate-200">{currentPage}</span> of{' '}
 <span className="font-bold text-slate-800 dark:text-slate-200">{Math.max(totalPages, 1)}</span>
 <span className="mx-0.5 text-slate-300 dark:text-slate-600">·</span>
 Showing <span className="font-bold text-slate-800 dark:text-slate-200">{startItem}</span>–
 <span className="font-bold text-slate-800 dark:text-slate-200">{endItem}</span> of{' '}
 <span className="font-bold text-slate-800 dark:text-slate-200">{totalItems}</span>
 {loadingMore && (
 <span
 className="ml-0.5 inline-block h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent"
 aria-label="Loading more"
 />
 )}
 </p>

 {totalPages > 1 && (
 <div className="flex flex-wrap items-center justify-center gap-1.5">
 <button
 type="button"
 onClick={() => onPageChange(currentPage - 1)}
 disabled={currentPage === 1}
 className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-ps-surface text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all inline-flex items-center gap-1 cursor-pointer"
 >
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
 </svg>
 <span>Prev</span>
 </button>

 {getPageNumbers().map((page, idx) =>
 page === '...' ? (
 <span key={`dots-${idx}`} className="px-1 text-xs font-bold text-slate-400">
 ...
 </span>
 ) : (
 <button
 key={page}
 type="button"
 onClick={() => onPageChange(page)}
 className={`min-w-[34px] h-[34px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
 currentPage === page
 ? 'bg-emerald-600 text-white shadow-sm'
 : 'bg-ps-surface border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
 }`}
 >
 {page}
 </button>
 )
 )}

 <button
 type="button"
 onClick={() => onPageChange(currentPage + 1)}
 disabled={currentPage === totalPages}
 className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-ps-surface text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all inline-flex items-center gap-1 cursor-pointer"
 >
 <span>Next</span>
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
 </svg>
 </button>
 </div>
 )}
 </div>
 )
}

const CATEGORY_MAP = {
 'Commercial': [
 'commercial', 'shop', 'dukan', 'dokan', 'dukaan', 'store', 'showroom', 'retail', 'kiosk',
 'office', 'dafter', 'daftar', 'desk', 'corporate',
 'warehouse', 'godown', 'go-down', 'godam', 'ware house', 'storage',
 'factory', 'karkhana', 'mill', 'plant', 'industrial unit',
 'building', 'plaza', 'tower', 'complex', 'commercial building', 'commercial plot', 'hall', 'space'
 ],
 'House': [
 'house', 'home', 'makan', 'kothi', 'bangla', 'banglow', 'bungalow', 'bunglow',
 'villa', 'villas', 'luxury villa', 'duplex', 'farmhouse', 'farm house', 'farm',
 'single storey', 'single story', 'double storey', 'double story', 'triple storey', 'triple story'
 ],
 'Flat': [
 'flat', 'apartment', 'apartments', 'flats', 'studio', 'penthouse',
 'portion', 'lower portion', 'upper portion', '1 bed', '2 bed', '3 bed', '4 bed'
 ],
 'Plot': [
 'plot', 'plots', 'file', 'files', 'residential plot', 'commercial plot',
 'agricultural land', 'industrial land', 'land', 'acre', 'bigha', 'sq yd'
 ]
}

const SUB_TYPE_KEYWORD_MAP = {
 'standard': ['standard', 'general', 'commercial', 'hall', 'space', 'shop', 'office', 'unit'],
 'shop': ['shop', 'shops', 'dukan', 'dokan', 'dukaan', 'store', 'showroom', 'retail', 'kiosk'],
 'office': ['office', 'dafter', 'daftar', 'desk', 'corporate'],
 'warehouse': ['warehouse', 'godown', 'go-down', 'godam', 'ware house', 'storage'],
 'factory': ['factory', 'karkhana', 'mill', 'plant', 'industrial unit'],
 'building': ['building', 'plaza', 'tower', 'complex', 'commercial building'],
 'bungalow': ['bungalow', 'banglow', 'bangla', 'bunglow', 'independent house'],
 'villa': ['villa', 'villas', 'luxury villa', 'duplex'],
 'farm house': ['farm house', 'farmhouse', 'farm', 'form house'],
 'single storey': ['single storey', 'single story', '1 storey', '1 story'],
 'double storey': ['double storey', 'double story', '2 storey', '2 story', 'g+1'],
 'triple storey': ['triple storey', 'triple story', '3 storey', '3 story', 'g+2'],
 'studio': ['studio', 'studio apartment', 'bachelor'],
 '1 bed': ['1 bed', '1bed', '1-bed', 'one bed', 'single bed'],
 '2 bed': ['2 bed', '2bed', '2-bed', 'two bed'],
 '3 bed': ['3 bed', '3bed', '3-bed', 'three bed'],
 'penthouse': ['penthouse', 'pent house'],
 'lower portion': ['lower portion', 'lower ground', 'ground portion'],
 'upper portion': ['upper portion', 'first floor portion', '1st floor portion'],
 'residential plot': ['residential plot', 'res plot', 'residential'],
 'commercial plot': ['commercial plot', 'comm plot', 'commercial'],
 'agricultural land': ['agricultural', 'agri', 'agriculture', 'zari', 'land'],
 'industrial land': ['industrial plot', 'industrial land', 'factory plot', 'industrial'],
}

const matchesPropertyType = (property, selectedType) => {
 if (!selectedType || selectedType === 'All') return true
 const keywords = CATEGORY_MAP[selectedType]
 if (!keywords) return true

 const textToSearch = [
 property.type,
 property.subType,
 property.title,
 property.category,
 property.summary,
 property.description,
 ].filter(Boolean).join(' ').toLowerCase()

 return keywords.some(kw => textToSearch.includes(kw))
}

const matchesSubType = (property, subType) => {
 if (!subType || subType === 'Any') return true
 const target = subType.toLowerCase()

 if (target === 'standard') {
 if (property.subType && property.subType.toLowerCase().includes('standard')) return true
 return true
 }

 const keywords = SUB_TYPE_KEYWORD_MAP[target] || [target]

 const textToSearch = [
 property.subType,
 property.type,
 property.title,
 property.summary,
 property.description,
 property.category,
 ].filter(Boolean).join(' ').toLowerCase()

 return keywords.some(kw => textToSearch.includes(kw))
}

function areaNameMatches(a, b) {
 return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
}

/** Precinct 19 / P19 / P-19 → "19" (letter suffix kept: 10A). */
function extractPrecinctCode(text) {
 const t = String(text || '')
 const m =
  t.match(/\bprecincts?\s*[-:]?\s*(\d{1,2}[A-Za-z]?)\b/i) ||
  t.match(/(?:^|[^A-Za-z0-9])P[\.\-\s]?(\d{1,2}[A-Za-z]?)\b/i)
 return m ? String(m[1]).toUpperCase() : null
}

function listingPrecinctCodes(text) {
 const t = String(text || '')
 const out = new Set()
 const push = (raw) => {
  const code = String(raw || '').toUpperCase()
  if (code) out.add(code)
 }
 let m
 const rePrecinct = /\bprecincts?\s*[-:]?\s*(\d{1,2}[A-Za-z]?)\b/gi
 const rePCode = /(?:^|[^A-Za-z0-9])P[\.\-\s]?(\d{1,2}[A-Za-z]?)\b/gi
 while ((m = rePrecinct.exec(t))) push(m[1])
 while ((m = rePCode.exec(t))) push(m[1])
 return out
}

function maskNonInventoryRequired(text) {
 return String(text || '')
  .replace(/\btenant\s+profile\s+required\b/gi, ' ')
  .replace(/\b(?:buyer|client|customer)?\s*profile\s+required\b/gi, ' ')
  .replace(/\b(?:confirm\s+|close\s+)?offers?\s+(?:is\s+)?(?:required|reqs?)\b/gi, ' ')
  .replace(/\bcomm[a-z]*\s+(?:is\s+)?required\b/gi, ' ')
  .replace(/\b(?:percentage|percent|covering|renovation|renovations)\s+(?:is\s+)?required\b/gi, ' ')
  .replace(/\brequired\s+(?:comm[a-z]*|percentage|percent|covering|renovation|renovations|profile|offer|quote)\b/gi, ' ')
  .replace(/\brequired\s+well\s+m\w*/gi, ' ')
  .replace(/\bwell\s+m[ae]nt\w*\s+required\b/gi, ' ')
  .replace(/\brequired\s+to\s+(?:build|construct)\b/gi, ' ')
  .replace(/\bstreet\s+required\b/gi, ' ')
  .replace(/\bquote\s+required\b/gi, ' ')
  .replace(/\brequired\s+\d+(?:\.\d+)?\s*%?\s*(?:white|black)\s*money\b/gi, ' ')
  .replace(/\b\d+(?:\.\d+)?\s*%\s*(?:white|black)?\s*(?:money\s+)?required\b/gi, ' ')
  .replace(/\b(?:white|black)\s*money\s+required\b/gi, ' ')
  .replace(/\bpercentage\s*%?\s*required\b/gi, ' ')
  .replace(/%\s*required\b/gi, ' ')
}

function isRequirementCard(item) {
 const raw = String(item.listingExcerpt || '').trim() || String(item.summary || '').trim()
 const text = maskNonInventoryRequired(raw)
 if (/\b(?:buyers?|clients?|investors?|tenants?|customers?)\s+(?:required|wanted|needed)\b|\b(?:looking\s+for|need)\s+(?:serious\s+)?(?:buyers?|clients?|investors?|tenants?)\b/i.test(text)) {
  return false
 }
 return /\b(?:reqs?|req\.|required|requirements?|chahiye|want(?:s|ed)?\s+to\s+(?:buy|purchase|rent)|looking\s+to\s+(?:buy|purchase|rent))\b/i.test(text)
}

function listingMatchesGoogleArea(item, area) {
 const needleRaw = String(area || '').trim()
 if (!needleRaw) return true
 // Structured card fields only — never raw WhatsApp body (sibling precinct bleed).
 const hay = [
  item.location,
  item.areaName,
  item.vicinity,
  item.city,
  item.title,
  item.listingExcerpt,
  ...(Array.isArray(item.placeTags) ? item.placeTags : []),
 ]
  .filter(Boolean)
  .join(' ')
  .toLowerCase()
  .replace(/[–—]/g, '-')

 const wantPrecinct = extractPrecinctCode(needleRaw)
 if (wantPrecinct) {
  return listingPrecinctCodes(hay).has(wantPrecinct)
 }

 const needle = needleRaw
  .toLowerCase()
  .replace(/[–—]/g, '-')
  .replace(/\s+/g, ' ')
  .trim()
 if (hay.includes(needle)) return true
 const compact = needle.replace(/\s+(area|commercial|society|block)$/i, '').trim()
 if (compact.length >= 4 && hay.includes(compact)) return true
 // Word-boundary fallback so "Sector 7" does not match "Sector 70"
 try {
  const re = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i')
  return re.test(hay)
 } catch (_) {
  return false
 }
}

function PhaseAreaChips({ areas, selected, onSelect, className = '' }) {
 const wrapRef = useRef(null)
 const [expanded, setExpanded] = useState(false)
 const [overflows, setOverflows] = useState(false)

 useLayoutEffect(() => {
  const el = wrapRef.current
  if (!el) return
  if (expanded) return
  setOverflows(el.scrollHeight > el.clientHeight + 2)
 }, [areas, expanded])

 useEffect(() => {
  setExpanded(false)
 }, [areas])

 if (!Array.isArray(areas) || areas.length === 0) return null
 return (
  <div>
   <div
    ref={wrapRef}
    className={`${className} ${expanded ? '' : 'max-h-[3.4rem] overflow-hidden'}`}
   >
    {areas.map((area) => {
     const active = areaNameMatches(selected, area)
     return (
      <button
       key={area}
       type="button"
       title={active ? `Clear ${area} filter` : `Show ${area} only`}
       onClick={() => onSelect(area)}
       className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
        active
         ? 'border-blue-600 bg-blue-600 text-white shadow-sm dark:border-blue-500 dark:bg-blue-500'
         : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:text-blue-300'
       }`}
      >
       {area}
      </button>
     )
    })}
   </div>
   {overflows && (
    <button
     type="button"
     onClick={() => setExpanded((open) => !open)}
     className="mt-1 text-[11px] font-bold text-blue-600 hover:underline dark:text-blue-400"
    >
     {expanded ? 'See less' : 'See more'}
    </button>
   )}
  </div>
 )
}

// 🏠 Main Results Page (also embeddable under dashboard search)
const Results = ({
 user,
 onSignOut,
 theme,
 setTheme,
 embedded = false,
 seedFilters = null,
 onClearResults = null,
 scrollParentRef = null,
}) => {
 const location = useLocation()
 const navigate = useNavigate()

 const sourceFilters = seedFilters || location.state?.filters || {}
 const initialFilters = {
 ...DEFAULT_FILTERS,
 ...sourceFilters,
 status: sourceFilters?.status || 'ALL',
 sortBy: sourceFilters?.sortBy || 'Newest First',
 }

 const [committed, setCommitted] = useState(initialFilters)
 const requirementOnly = String(committed.propertyType || '') === 'Requirement'
 const [draftFilters, setDraftFilters] = useState(initialFilters)
 // Frontend-only view filters over already-loaded API results (not sent to backend)
 const [viewStatus, setViewStatus] = useState('ALL')
 const [viewSortBy, setViewSortBy] = useState('Newest First')
 const [loading, setLoading] = useState(true)

 // When embedded under dashboard, re-run when parent commits a new search
 useEffect(() => {
  if (!embedded || !seedFilters) return
  const next = {
   ...DEFAULT_FILTERS,
   ...seedFilters,
   status: seedFilters?.status || 'ALL',
   sortBy: seedFilters?.sortBy || 'Newest First',
  }
  setCommitted(next)
  setDraftFilters(next)
  setViewStatus('ALL')
  setViewSortBy('Newest First')
  setCurrentPage(1)
 }, [embedded, seedFilters])
 const [loadingMore, setLoadingMore] = useState(false)
 const [showSearchAnim, setShowSearchAnim] = useState(true)
 const [results, setResults] = useState([])
 const [resultTotal, setResultTotal] = useState(null)
 const [phaseAreas, setPhaseAreas] = useState([])
 const [selectedPhaseArea, setSelectedPhaseArea] = useState('')
 const phaseAreasRef = useRef([])
 const [error, setError] = useState('')
 const [currentPage, setCurrentPage] = useState(1)
 const [selectedProperty, setSelectedProperty] = useState(null)
 const [sidebarOpen, setSidebarOpen] = useState(false)
 const scrollRef = useRef(null)
 const [showScrollTop, setShowScrollTop] = useState(false)
 const scrollTopVisibleRef = useRef(false)
 const searchGenRef = useRef(0)
 const [favoriteTick, setFavoriteTick] = useState(0)
 const [togglingFavoriteId, setTogglingFavoriteId] = useState(null)

 // 🧠 AI Normalization Status (kept for API — not shown prominently in UI)
 const [, setNormalizeStatus] = useState(null)
 const [, setLoadingNormalize] = useState(false)
 const [, setNormalizeLogs] = useState([])
 const [, setNormalizationReasons] = useState([])
 const [statusOptions, setStatusOptions] = useState(PROPERTY_STATUS_ENUM)
 const [updatingStatusId, setUpdatingStatusId] = useState(null)

 useEffect(() => {
 let active = true

 propertyApi.getStatuses()
 .then((response) => {
 const statuses = response?.data?.statuses || response?.statuses
 if (active && Array.isArray(statuses) && statuses.length > 0) {
 setStatusOptions([...new Set(statuses.map((status) => String(status).trim().toUpperCase()).filter(Boolean))])
 }
 })
 .catch(() => {
 if (active) setStatusOptions(PROPERTY_STATUS_ENUM)
 })

 return () => { active = false }
 }, [])

 // Keep search cards in sync with Favorites (status + heart)
 useEffect(() => {
  return subscribePropertySync((patch) => {
   if (!patch?.propertyId) return
   setResults((prev) => prev.map((item) => {
    if (String(item.id) !== String(patch.propertyId)) return item
    let next = item
    if (patch.status != null) next = { ...next, status: patch.status }
    if (typeof patch.isFavourite === 'boolean') next = { ...next, isFavourite: patch.isFavourite }
    return next
   }))
   setSelectedProperty((prev) => {
    if (!prev || String(prev.id) !== String(patch.propertyId)) return prev
    let next = prev
    if (patch.status != null) next = { ...next, status: patch.status }
    if (typeof patch.isFavourite === 'boolean') next = { ...next, isFavourite: patch.isFavourite }
    return next
   })
   if (typeof patch.isFavourite === 'boolean') setFavoriteTick((n) => n + 1)
  })
 }, [])

 const handleToggleFavorite = useCallback(async (property) => {
 if (!property?.id || togglingFavoriteId === property.id) return
 setTogglingFavoriteId(property.id)
 const previous = Boolean(property.isFavourite)
 const optimistic = !previous
 // Optimistic UI + cross-page sync
 setResults((prev) => prev.map((item) => (
 String(item.id) === String(property.id) ? { ...item, isFavourite: optimistic } : item
 )))
 setSelectedProperty((prev) => (
 prev && String(prev.id) === String(property.id) ? { ...prev, isFavourite: optimistic } : prev
 ))
 publishPropertyPatch(property.id, {
 isFavourite: optimistic,
 property: optimistic ? { ...property, isFavourite: true } : undefined,
 })
 setFavoriteTick((n) => n + 1)
 try {
 const res = await favoritesApi.toggle(property.id)
 const next = Boolean(res?.data?.isFavourite ?? res?.data?.is_favourite ?? optimistic)
 setResults((prev) => prev.map((item) => (
 String(item.id) === String(property.id) ? { ...item, isFavourite: next } : item
 )))
 setSelectedProperty((prev) => (
 prev && String(prev.id) === String(property.id) ? { ...prev, isFavourite: next } : prev
 ))
 publishPropertyPatch(property.id, {
 isFavourite: next,
 property: next ? { ...property, isFavourite: true } : undefined,
 })
 } catch (err) {
 setResults((prev) => prev.map((item) => (
 String(item.id) === String(property.id) ? { ...item, isFavourite: previous } : item
 )))
 setSelectedProperty((prev) => (
 prev && String(prev.id) === String(property.id) ? { ...prev, isFavourite: previous } : prev
 ))
 publishPropertyPatch(property.id, {
 isFavourite: previous,
 property: previous ? { ...property, isFavourite: true } : undefined,
 })
 setError(err.message || 'Failed to update favourite')
 } finally {
 setTogglingFavoriteId(null)
 setFavoriteTick((n) => n + 1)
 }
 }, [togglingFavoriteId])

 const applyCommentsToProperty = useCallback((propertyId, comments) => {
 setResults((prev) => prev.map((item) => (
 item.id === propertyId ? { ...item, comments } : item
 )))
 setSelectedProperty((prev) => (
 prev?.id === propertyId ? { ...prev, comments } : prev
 ))
 }, [])

 const handleRefreshComments = useCallback(async (propertyId) => {
 if (!propertyId) return
 try {
 const listed = await propertyCommentsApi.list(propertyId)
 const comments = listed?.data?.comments
 if (Array.isArray(comments)) applyCommentsToProperty(propertyId, comments.slice(0, 1))
 } catch (_) { /* optional — property may still open */ }
 }, [applyCommentsToProperty])

 const handleSaveComment = useCallback(async (text, existingComment = null) => {
 const propertyId = selectedProperty?.id
 const note = String(text || '').trim()
 if (!propertyId || !note) return
 const commentId = existingComment?.id
 if (commentId) {
 await propertyCommentsApi.update(propertyId, commentId, note)
 } else {
 await propertyCommentsApi.add(propertyId, note)
 }
 try {
 const listed = await propertyCommentsApi.list(propertyId)
 const comments = listed?.data?.comments
 if (Array.isArray(comments) && comments.length) {
 applyCommentsToProperty(propertyId, comments.slice(0, 1))
 return
 }
 } catch (_) { /* fall through */ }
 applyCommentsToProperty(propertyId, [{
 id: commentId || undefined,
 comment: note,
 createdAt: existingComment?.createdAt || new Date().toISOString(),
 }])
 }, [selectedProperty?.id, applyCommentsToProperty])

 const handleDeleteComment = useCallback(async (existingComment = null) => {
 const propertyId = selectedProperty?.id
 const commentId = existingComment?.id
 if (!propertyId || !commentId) return
 await propertyCommentsApi.remove(propertyId, commentId)
 applyCommentsToProperty(propertyId, [])
 }, [selectedProperty?.id, applyCommentsToProperty])

 const handleRequestStatusChange = async (property, nextStatus) => {
 if (!property?.id || !nextStatus || updatingStatusId === property.id) return
 if (String(property.status || '').toUpperCase() === String(nextStatus).toUpperCase()) return

 const propertyId = property.id
 const previousStatus = results.find((item) => String(item.id) === String(propertyId))?.status || property.status || 'AVAILABLE'

 setUpdatingStatusId(propertyId)
 setResults((prev) => prev.map((item) => (
 String(item.id) === String(propertyId) ? { ...item, status: nextStatus } : item
 )))
 setSelectedProperty((prev) => (
 prev && String(prev.id) === String(propertyId) ? { ...prev, status: nextStatus } : prev
 ))
 publishPropertyPatch(propertyId, { status: nextStatus })

 try {
 await propertyFeedbackApi.submitStatusFeedback(propertyId, {
 status: nextStatus,
 feedback: '',
 })
 } catch (err) {
 setResults((prev) => prev.map((item) => (
 String(item.id) === String(propertyId) ? { ...item, status: previousStatus } : item
 )))
 setSelectedProperty((prev) => (
 prev && String(prev.id) === String(propertyId) ? { ...prev, status: previousStatus } : prev
 ))
 publishPropertyPatch(propertyId, { status: previousStatus })
 setError(err.message || 'Failed to update property status')
 } finally {
 setUpdatingStatusId(null)
 }
 }

 // 📡 Fetch Normalization Status from /api/normalize/status and analyze reasoning
 const fetchNormalizationStatus = async (currentResults = [], currentFilters = committed) => {
 setLoadingNormalize(true)
 const logTime = new Date().toLocaleTimeString()
 const newLogs = []
 
 newLogs.push(`[${logTime}] 🔍 Querying /api/normalize/status for active user...`)
 console.group(`🤖 [AI Normalization Pipeline - ${logTime}]`)
 console.log('🔍 Active Search Filters:', currentFilters)
 console.log('📡 Calling GET /api/normalize/status...')

 try {
 const statusRes = await normalizeApi.getStatus()
 const rawData = statusRes?.data || statusRes
 console.log('📊 [Normalize API Status Response]:', statusRes)
 newLogs.push(`[${new Date().toLocaleTimeString()}] ✅ Status Received: ${JSON.stringify(rawData?.status || rawData?.message || 'Active')}`)
 
 setNormalizeStatus(statusRes)

 const reasons = analyzeNormalizationReasons(currentResults, currentFilters, rawData)
 setNormalizationReasons(reasons)
 
 console.log('💡 [Why Normalization Occurred - Active Reasoning Categories]:', reasons)
 newLogs.push(`[${new Date().toLocaleTimeString()}] 💡 Computed ${reasons.length} active reasoning categories (Price, Location, Intent, Slang NLP)`)
 console.groupEnd()
 } catch (err) {
 console.warn('⚠️ [Normalize API Warning]:', err.message)
 newLogs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Normalization API Check: ${err.message}`)
 
 const fallbackReasons = analyzeNormalizationReasons(currentResults, currentFilters, { status: 'Offline / Standalone', message: err.message })
 setNormalizationReasons(fallbackReasons)
 setNormalizeStatus({ status: 'offline', message: err.message })
 console.groupEnd()
 } finally {
 setLoadingNormalize(false)
 setNormalizeLogs(prev => [...newLogs, ...prev].slice(0, 60))
 }
 }

 const committedKey = JSON.stringify(committed)
 const prevCommittedKeyRef = useRef(committedKey)

 useEffect(() => {
 const gen = ++searchGenRef.current
 // Broad search changed → drop chip refine in the same tick (avoid stale chip search).
 const committedChanged = prevCommittedKeyRef.current !== committedKey
 if (committedChanged) {
  prevCommittedKeyRef.current = committedKey
  phaseAreasRef.current = []
  if (selectedPhaseArea) setSelectedPhaseArea('')
 }
 const chipArea = committedChanged ? '' : selectedPhaseArea
 const searchFilters = {
  ...committed,
  // Chip refine hits the API for that sub-area (Precinct 19), not client-only paint.
  location: chipArea || committed.location || committed.query || '',
 }
 setLoading(true)
 setLoadingMore(false)
 setError('')
 setCurrentPage(1)
 setShowSearchAnim(true)
 const animTimer = setTimeout(() => setShowSearchAnim(false), SEARCH_ANIM_MS)

 const MAX_FETCH = 10000
 // Progressive chunks: 30 (instant) → 80 → 80 → 200 → 200…
 const chunkSizeFor = (batchIndex) => {
  if (batchIndex === 0) return 30
  if (batchIndex <= 2) return 80
  return 200
 }

 const appendUnique = (prev, next) => {
  if (!next.length) return prev
  const seen = new Set(prev.map((p) => p.id))
  const add = next.filter((p) => p.id != null && !seen.has(p.id))
  return add.length ? [...prev, ...add] : prev
 }

 const fetchPage = async (offset, limit, { skipCount = false } = {}) => {
  try {
   return await mlSearchApi.dashboardSearch({
    ...searchFilters,
    limit,
    offset,
    skipCount,
   })
  } catch (mlError) {
   console.warn('ML dashboard-search failed, falling back to property filter API:', mlError.message)
   return propertyApi.filterProperties({
    ...searchFilters,
    limit,
    offset,
    skipCount,
   })
  }
 }

 const parsePage = (res) => {
  const rawList = parseMLSearchResults(res)
  const mapped = rawList.length
   ? rawList.map(normalizeMLResult)
   : (res?.data?.properties || res?.properties || []).map(normalizeFilterProperty)
  return syncPropertiesFromApi(mapped)
 }

 const loadFavouriteCards = async () => {
  try {
   const res = await favoritesApi.list({ limit: 1000, offset: 0 })
   const rows = res?.data?.favourites || res?.data?.favorites || []
   return rows
    .map((row, i) => mapApiPropertyCard({ ...row, isFavourite: true }, i))
    .filter(Boolean)
    .map((p) => ({ ...p, isFavourite: true }))
  } catch (_) {
   return null
  }
 }

 const runSearch = async () => {
  try {
   // Server favourites are source of truth after login (not in-memory sync)
   const favouriteCardsPromise = loadFavouriteCards()

   const firstLimit = chunkSizeFor(0)
   const firstRes = await fetchPage(0, firstLimit, { skipCount: false })
   if (searchGenRef.current !== gen) return

   let firstBatch = parsePage(firstRes)
   const favouriteCards = await favouriteCardsPromise
   if (searchGenRef.current !== gen) return
   if (Array.isArray(favouriteCards)) {
    firstBatch = mergeFavouritesIntoResults(firstBatch, favouriteCards)
   }

   const total =
    Number(
     firstRes?.totalMatched ??
      firstRes?.count ??
      firstRes?.data?.totalMatched ??
      firstRes?.data?.total ??
      firstBatch.length
    ) || firstBatch.length

   const areas = (firstRes?.phaseAreas || firstRes?.data?.phaseAreas || [])
    .filter((name) => String(name || '').trim())
   // Keep the broad-search chip strip while a sub-area chip is active.
   if (!chipArea) {
    phaseAreasRef.current = areas
    setPhaseAreas(areas)
   } else if (phaseAreasRef.current.length) {
    setPhaseAreas(phaseAreasRef.current)
   } else if (areas.length) {
    setPhaseAreas(areas)
   }
   setResults(firstBatch)
   setResultTotal(total)
   setLoading(false)
   fetchNormalizationStatus(firstBatch, searchFilters)

   if (firstBatch.length >= total || firstBatch.length < firstLimit) {
    setLoadingMore(false)
    return
   }

   setLoadingMore(true)
   let loaded = firstBatch.length
   let batchIndex = 1

   while (searchGenRef.current === gen && loaded < total && loaded < MAX_FETCH) {
    const limit = chunkSizeFor(batchIndex)
    const moreRes = await fetchPage(loaded, limit, { skipCount: true })
    if (searchGenRef.current !== gen) return
    let batch = parsePage(moreRes)
    if (Array.isArray(favouriteCards)) {
     batch = mergeFavouritesIntoResults(batch, favouriteCards)
    }
    if (!batch.length) break

    setResults((prev) => appendUnique(prev, batch))
    loaded += batch.length
    batchIndex += 1
    if (batch.length < limit) break
   }
  } catch (err) {
   if (searchGenRef.current !== gen) return
   console.error('Search API Error:', err)
   setError(err.message || 'Failed to search properties')
   setResults([])
   setResultTotal(0)
   fetchNormalizationStatus([], searchFilters)
  } finally {
   if (searchGenRef.current === gen) {
    setLoading(false)
    setLoadingMore(false)
   }
  }
 }

 runSearch()

 return () => {
  clearTimeout(animTimer)
  searchGenRef.current += 1
 }
 }, [committed, selectedPhaseArea])

 // Always newest-first for the results list (no client refine / sort UI)
 const filteredResults = useMemo(() => {
 const list = Array.isArray(results) ? results : []
 const statusKey = String(viewStatus || 'ALL').toUpperCase()
 const statusScoped = statusKey === 'ALL'
  ? list
  : list.filter((item) => item && String(item.status || 'AVAILABLE').toUpperCase() === statusKey)
 const kindScoped = requirementOnly
  ? statusScoped.filter((item) => item && isRequirementCard(item))
  : statusScoped
 const scoped = selectedPhaseArea
  ? kindScoped.filter((item) => listingMatchesGoogleArea(item, selectedPhaseArea))
  : kindScoped
 return sortResults(scoped, viewSortBy || 'Newest First')
 }, [results, viewStatus, viewSortBy, selectedPhaseArea, requirementOnly])

 // 📄 Pagination — use loaded results length (backend now returns full match set)
 const displayTotal = filteredResults.length
 const totalPages = Math.ceil(displayTotal / ITEMS_PER_PAGE) || 1
 const paginatedResults = useMemo(() => {
 const start = (currentPage - 1) * ITEMS_PER_PAGE
 return filteredResults.slice(start, start + ITEMS_PER_PAGE)
 }, [filteredResults, currentPage])

 const handlePageChange = (newPage) => {
 if (newPage >= 1 && newPage <= totalPages) {
 setCurrentPage(newPage)
 const scroller = embedded ? scrollParentRef?.current : scrollRef.current
 scroller?.scrollTo({ top: 0, behavior: 'smooth' })
 }
 }

 const handleScroll = useCallback((event) => {
 const shouldShow = event.currentTarget.scrollTop > 120
 if (scrollTopVisibleRef.current !== shouldShow) {
 scrollTopVisibleRef.current = shouldShow
 setShowScrollTop(shouldShow)
 }
 }, [])

 const scrollToTop = useCallback(() => {
 scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
 }, [])

 const openDashboardTab = (tab = 'search') => {
 localStorage.setItem('user_active_tab', tab)
 if (embedded && typeof onClearResults === 'function') {
  onClearResults()
  return
 }
 navigate('/dashboard')
 }

 const handleResearch = (nextFilters) => {
 const normalized = {
 ...DEFAULT_FILTERS,
 ...nextFilters,
 status: nextFilters?.status || 'ALL',
 sortBy: nextFilters?.sortBy || 'Newest First',
 }
 setDraftFilters(normalized)
 setCommitted(normalized)
 setViewStatus('ALL')
 setViewSortBy('Newest First')
 setCurrentPage(1)
 try {
 localStorage.setItem('property_search_filters', JSON.stringify(normalized))
 } catch (_) {}
 }

 const handlePhaseAreaClick = (area) => {
  // Toggle chip → triggers API re-search for that sub-area (see effect deps).
  setSelectedPhaseArea((prev) => (areaNameMatches(prev, area) ? '' : String(area || '').trim()))
  setCurrentPage(1)
 }

 const resultsBody = (
 <div className={`mx-auto w-full max-w-[1600px] ${embedded ? 'px-3 pb-8 pt-3 sm:px-5 sm:pt-4' : 'p-4 sm:p-5'}`}>
 {error && (
 <div className="mb-4 flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
 <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
 {error}
 </div>
 )}

 <AnimatePresence mode="wait">
 {showSearchAnim ? (
 <SearchEngineLoader key="search-engine" />
 ) : loading ? (
 <motion.div
 key="loading-skeleton"
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 transition={{ duration: 0.25 }}
 >
 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
 {[...Array(8)].map((_, i) => <CardSkeleton key={i} />)}
 </div>
 </motion.div>
 ) : filteredResults.length === 0 ? (
 <motion.div
 key="empty"
 initial={{ opacity: 0, y: 12 }}
 animate={{ opacity: 1, y: 0 }}
 className="rounded-xl border border-ps bg-ps-surface py-16 text-center dark:border-slate-700 "
 >
 <svg className="mx-auto mb-3 h-12 w-12 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>
 <p className="font-bold text-slate-800 dark:text-slate-100">No properties found</p>
 <p className="mt-1 text-sm text-slate-500">Try adjusting your search above</p>
 </motion.div>
 ) : (
 <div key="grid-results">
 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
 {paginatedResults.map((p) => (
 <PropertyCard
 key={`${p.id}-${favoriteTick}`}
 p={p}
 onSelect={setSelectedProperty}
 favorited={Boolean(p.isFavourite)}
 onToggleFavorite={handleToggleFavorite}
 asBudget={requirementOnly}
 />
 ))}
 </div>
 <Pagination
 currentPage={currentPage}
 totalPages={totalPages}
 totalItems={displayTotal}
 itemsPerPage={ITEMS_PER_PAGE}
 onPageChange={handlePageChange}
 loadingMore={loadingMore}
 />
 </div>
 )}
 </AnimatePresence>
 </div>
 )

 const resultsMain = (
 <main
 ref={scrollRef}
 onScroll={handleScroll}
 className="flex-1 overflow-y-auto overscroll-y-contain"
 >
 {resultsBody}
 </main>
 )

 if (embedded) {
 return (
 <div className="relative z-10 w-full bg-ps-page">
 <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-200/70 px-3 py-2.5 sm:px-5 dark:border-slate-700">
 <div className="min-w-0 flex-1">
 <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
 {loading || showSearchAnim
 ? 'Searching…'
 : `${displayTotal.toLocaleString()} result${displayTotal === 1 ? '' : 's'}`}
 </p>
 <PhaseAreaChips
  areas={phaseAreas}
  selected={selectedPhaseArea}
  onSelect={handlePhaseAreaClick}
  className="mt-1.5 flex flex-wrap gap-1.5"
 />
 </div>
 <div className="flex flex-wrap items-center gap-2">
 <select
 className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
 value={viewStatus}
 onChange={(e) => {
 setViewStatus(e.target.value)
 setCurrentPage(1)
 }}
 >
 <option value="ALL">All statuses</option>
 {statusOptions.map((s) => (
 <option key={s} value={s}>{s}</option>
 ))}
 </select>
 <select
 className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
 value={viewSortBy}
 onChange={(e) => {
 setViewSortBy(e.target.value)
 setCurrentPage(1)
 }}
 >
 <option value="Newest First">Newest First</option>
 <option value="Oldest First">Oldest First</option>
 <option value="Price: Low to High">Price: Low to High</option>
 <option value="Price: High to Low">Price: High to Low</option>
 </select>
 {typeof onClearResults === 'function' && (
 <button
 type="button"
 onClick={onClearResults}
 className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
 >
 Clear
 </button>
 )}
 </div>
 </div>
 {resultsBody}
 <PropertyModal
 property={selectedProperty}
 onClose={() => setSelectedProperty(null)}
 statusOptions={statusOptions}
 updatingStatusId={updatingStatusId}
 onRequestStatusChange={handleRequestStatusChange}
 favorited={Boolean(selectedProperty?.isFavourite)}
 onToggleFavorite={handleToggleFavorite}
 onSaveComment={handleSaveComment}
 onDeleteComment={handleDeleteComment}
 onRefreshComments={handleRefreshComments}
 asBudget={requirementOnly}
 />
 </div>
 )
 }

 return (
 <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-800 bg-ps-input dark:text-slate-100">
 <Sidebar
 user={user}
 activeTab="search"
 setActiveTab={openDashboardTab}
 onSignOut={onSignOut}
 navItems={USER_NAV}
 isAdmin={false}
 isOpen={sidebarOpen}
 onClose={() => setSidebarOpen(false)}
 mobileDrawerFrom="right"
 theme={theme}
 setTheme={setTheme}
 />
 <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
 <ResultsToolbar
 draftFilters={draftFilters}
 setDraftFilters={setDraftFilters}
 onSearch={handleResearch}
 onBack={() => openDashboardTab('search')}
 onOpenSidebar={() => setSidebarOpen(true)}
 viewStatus={viewStatus}
 setViewStatus={(v) => {
 setViewStatus(v)
 setCurrentPage(1)
 }}
 viewSortBy={viewSortBy}
 setViewSortBy={(v) => {
 setViewSortBy(v)
 setCurrentPage(1)
 }}
 />
 <PhaseAreaChips
  areas={phaseAreas}
  selected={selectedPhaseArea}
  onSelect={handlePhaseAreaClick}
  className="flex flex-wrap gap-1.5 border-b border-slate-200/70 px-3 py-2 sm:px-5 dark:border-slate-700"
 />

 {resultsMain}

 <AnimatePresence>
 {showScrollTop && (
 <motion.button
 type="button"
 initial={{ opacity: 0, y: 16, scale: 0.92 }}
 animate={{ opacity: 1, y: 0, scale: 1 }}
 exit={{ opacity: 0, y: 16, scale: 0.92 }}
 transition={{ type: 'spring', stiffness: 420, damping: 28 }}
 onClick={scrollToTop}
 className="absolute bottom-6 right-6 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:border-emerald-300 hover:text-emerald-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-400"
 aria-label="Scroll to top"
 >
 <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
 </svg>
 </motion.button>
 )}
 </AnimatePresence>
 </div>

 <PropertyModal
 property={selectedProperty}
 onClose={() => setSelectedProperty(null)}
 statusOptions={statusOptions}
 updatingStatusId={updatingStatusId}
 onRequestStatusChange={handleRequestStatusChange}
 favorited={Boolean(selectedProperty?.isFavourite)}
 onToggleFavorite={handleToggleFavorite}
 onSaveComment={handleSaveComment}
 onDeleteComment={handleDeleteComment}
 onRefreshComments={handleRefreshComments}
 asBudget={requirementOnly}
 />
 </div>
 )
}

export default Results
