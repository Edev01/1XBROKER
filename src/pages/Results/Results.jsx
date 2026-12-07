import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react'
import { SearchX } from 'lucide-react'
import { DEFAULT_FILTERS } from '../../components/PropertyFilters/PropertyFilters'
import PropertyCard, { PropertyGrid, PropertyGridSkeleton } from '../../components/PropertyCard/PropertyCard'
import { EmptyState, Notice } from '../../components/ui'
import PropertyModal from '../../components/PropertyModal/PropertyModal'
import { mlSearchApi, normalizeApi, propertyApi, PROPERTY_STATUS_SELECTABLE, favoritesApi, propertyFeedbackApi, propertyCommentsApi } from '../../api'
import { mapApiPropertyCard } from '../../utils/favorites'
import {
  mergeFavouritesIntoResults,
  publishPropertyPatch,
  subscribePropertySync,
  syncPropertiesFromApi,
} from '../../utils/propertySync'

const ITEMS_PER_PAGE = 20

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
 <div className="mt-6 flex flex-col items-center gap-4 border-t border-line pt-4 dark:border-slate-800">
 <p className="inline-flex items-center justify-center gap-2 text-center text-xs font-semibold text-muted dark:text-slate-400">
 Page <span className="font-bold text-ink dark:text-slate-200">{currentPage}</span> of{' '}
 <span className="font-bold text-ink dark:text-slate-200">{Math.max(totalPages, 1)}</span>
 <span className="ml-2">Showing</span> <span className="font-bold text-ink dark:text-slate-200">{startItem}</span>–
 <span className="font-bold text-ink dark:text-slate-200">{endItem}</span> of{' '}
 <span className="font-bold text-ink dark:text-slate-200">{totalItems}</span>
 {loadingMore && (
 <span
 className="ml-0.5 inline-block h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"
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
 className="px-3 py-1.5 rounded-xl border border-line dark:border-slate-700 bg-ps-surface text-xs font-bold text-ink dark:text-slate-300 hover:bg-sunken dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all inline-flex items-center gap-1 cursor-pointer"
 >
 <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
 </svg>
 <span>Prev</span>
 </button>

 {getPageNumbers().map((page, idx) =>
 page === '...' ? (
 <span key={`dots-${idx}`} className="px-1 text-xs font-bold text-muted">
 ...
 </span>
 ) : (
 <button
 key={page}
 type="button"
 onClick={() => onPageChange(page)}
 className={`min-w-[34px] h-[34px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
 currentPage === page
 ? 'bg-primary text-white shadow-sm'
 : 'bg-ps-surface border border-line dark:border-slate-700 text-ink dark:text-slate-300 hover:bg-sunken dark:hover:bg-slate-700'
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
 className="px-3 py-1.5 rounded-xl border border-line dark:border-slate-700 bg-ps-surface text-xs font-bold text-ink dark:text-slate-300 hover:bg-sunken dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all inline-flex items-center gap-1 cursor-pointer"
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
       className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
        active
         ? 'border-brand-600 bg-brand-600 text-white shadow-sm dark:border-brand-500 dark:bg-brand-500'
         : 'border-line bg-surface text-muted hover:border-brand-300 hover:text-link dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-brand-400 dark:hover:text-brand-300'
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
     className="mt-1 text-xs font-bold text-link hover:underline dark:text-brand-400"
    >
     {expanded ? 'See less' : 'See more'}
    </button>
   )}
  </div>
 )
}

// 🏠 Main Results Page (also embeddable under dashboard search)
const Results = ({
 seedFilters = null,
 scrollParentRef = null,
}) => {
 const sourceFilters = seedFilters || {}
 const initialFilters = {
 ...DEFAULT_FILTERS,
 ...sourceFilters,
 status: sourceFilters?.status || 'ALL',
 sortBy: sourceFilters?.sortBy || 'Newest First',
 }

 const [committed, setCommitted] = useState(initialFilters)
 const requirementOnly = String(committed.propertyType || '') === 'Requirement'
 // Frontend-only view filters over already-loaded API results (not sent to backend)
 const [viewStatus, setViewStatus] = useState('ALL')
 const [viewSortBy, setViewSortBy] = useState('Newest First')
 const [loading, setLoading] = useState(true)

 // When embedded under dashboard, re-run when parent commits a new search
 useEffect(() => {
  if (!seedFilters) return
  const next = {
   ...DEFAULT_FILTERS,
   ...seedFilters,
   status: seedFilters?.status || 'ALL',
   sortBy: seedFilters?.sortBy || 'Newest First',
  }
  setCommitted(next)
  setViewStatus('ALL')
  setViewSortBy('Newest First')
  setCurrentPage(1)
 }, [seedFilters])
 const [loadingMore, setLoadingMore] = useState(false)
 // Cards arrive one after another for a new search, not when paging
 const [staggerCards, setStaggerCards] = useState(true)
 const [results, setResults] = useState([])
 const [resultTotal, setResultTotal] = useState(null)
 const [phaseAreas, setPhaseAreas] = useState([])
 const [selectedPhaseArea, setSelectedPhaseArea] = useState('')
 const phaseAreasRef = useRef([])
 const [error, setError] = useState('')
 const [currentPage, setCurrentPage] = useState(1)
 const [selectedProperty, setSelectedProperty] = useState(null)
 const searchGenRef = useRef(0)
 const [togglingFavoriteId, setTogglingFavoriteId] = useState(null)

 // 🧠 AI Normalization Status (kept for API — not shown prominently in UI)
 const [, setNormalizeStatus] = useState(null)
 const [, setLoadingNormalize] = useState(false)
 const [, setNormalizeLogs] = useState([])
 const [, setNormalizationReasons] = useState([])
 const [statusOptions] = useState(PROPERTY_STATUS_SELECTABLE)
 const [updatingStatusId, setUpdatingStatusId] = useState(null)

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
 setStaggerCards(true)

 const MAX_FETCH = 100000
 // First page stays small. Later pages walk the rest of the match.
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

 const fetchPage = async (offset, limit, { skipCount = false, afterId = null } = {}) => {
  try {
   return await mlSearchApi.dashboardSearch({
    ...searchFilters,
    limit,
    offset,
    skipCount,
    afterId,
   })
  } catch (mlError) {
   console.warn('ML dashboard-search failed, falling back to property filter API:', mlError.message)
   return propertyApi.filterProperties({
    ...searchFilters,
    limit,
    offset,
    skipCount,
    afterId,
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

   let hasMore = firstRes?.hasMore === true || firstRes?.data?.hasMore === true
   let cursor = Number(firstRes?.nextCursor ?? firstRes?.data?.nextCursor) || null
   if (!hasMore || !cursor) {
    setLoadingMore(false)
    return
   }

   setLoadingMore(true)
   let loaded = firstBatch.length
   let batchIndex = 1

   while (searchGenRef.current === gen && hasMore && cursor && loaded < MAX_FETCH) {
    const limit = chunkSizeFor(batchIndex)
    const moreRes = await fetchPage(loaded, limit, { skipCount: true, afterId: cursor })
    if (searchGenRef.current !== gen) return
    let batch = parsePage(moreRes)
    if (Array.isArray(favouriteCards)) {
     batch = mergeFavouritesIntoResults(batch, favouriteCards)
    }
    if (!batch.length) break

    const nextCursor = Number(moreRes?.nextCursor ?? moreRes?.data?.nextCursor) || null
    hasMore = moreRes?.hasMore === true || moreRes?.data?.hasMore === true
    if (!nextCursor || nextCursor >= cursor) break
    cursor = nextCursor
    setResults((prev) => appendUnique(prev, batch))
    loaded += batch.length
    batchIndex += 1
    if (!hasMore) break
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

 // Heading is the full match. Page buttons follow the cards loaded so far.
 const clientScoped = String(viewStatus || 'ALL').toUpperCase() !== 'ALL' || requirementOnly
 const headlineTotal = !clientScoped && resultTotal != null ? resultTotal : filteredResults.length
 const displayTotal = filteredResults.length
 const totalPages = Math.ceil(displayTotal / ITEMS_PER_PAGE) || 1
 const paginatedResults = useMemo(() => {
 const start = (currentPage - 1) * ITEMS_PER_PAGE
 return filteredResults.slice(start, start + ITEMS_PER_PAGE)
 }, [filteredResults, currentPage])

 const handlePageChange = (newPage) => {
 if (newPage >= 1 && newPage <= totalPages) {
 setStaggerCards(false)
 setCurrentPage(newPage)
 const scroller = scrollParentRef?.current || document.getElementById('main')
 scroller?.scrollTo({ top: 0, behavior: 'smooth' })
 }
 }

 const handlePhaseAreaClick = (area) => {
  // Toggle chip → triggers API re-search for that sub-area (see effect deps).
  setSelectedPhaseArea((prev) => (areaNameMatches(prev, area) ? '' : String(area || '').trim()))
  setCurrentPage(1)
 }

 const resultsBody = (
 <div className={`mx-auto w-full max-w-[1600px] px-4 pb-8 pt-4 sm:px-6 lg:px-8`}>
 {error ? <Notice tone="danger" title="Something went wrong" className="mb-4">{error}</Notice> : null}

 {loading ? (
 <PropertyGridSkeleton />
 ) : filteredResults.length === 0 ? (
 error ? null : (
 <EmptyState
 icon={SearchX}
 title={committed.priceFlagged ? 'No flagged prices' : 'No properties found'}
 description={committed.priceFlagged
 ? 'Listings with a price that looks wrong will appear here.'
 : 'Try removing a filter, widening the price range or searching a nearby area.'}
 />
 )
 ) : (
 <>
 <PropertyGrid>
 {paginatedResults.map((p, index) => (
 <PropertyCard
 key={p.id}
 p={p}
 order={staggerCards ? index : undefined}
 onSelect={setSelectedProperty}
 favorited={Boolean(p.isFavourite)}
 onToggleFavorite={handleToggleFavorite}
 asBudget={requirementOnly}
 />
 ))}
 </PropertyGrid>
 <Pagination
 currentPage={currentPage}
 totalPages={totalPages}
 totalItems={headlineTotal}
 itemsPerPage={ITEMS_PER_PAGE}
 onPageChange={handlePageChange}
 loadingMore={loadingMore}
 />
 </>
 )}
 </div>
 )

 return (
 <div className="relative z-10 w-full bg-ps-page">
 <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 lg:px-8">
 <p className="text-sm font-semibold text-ink dark:text-slate-200">
 {loading
 ? 'Searching…'
 : `${headlineTotal.toLocaleString()} result${headlineTotal === 1 ? '' : 's'}`}
 </p>
 <PhaseAreaChips
  areas={phaseAreas}
  selected={selectedPhaseArea}
  onSelect={handlePhaseAreaClick}
  className="mt-1.5 flex flex-wrap gap-1.5"
 />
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

export default Results
