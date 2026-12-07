/**
 * Backend address. Set VITE_SCRAPPER_URL in the hosting settings or in .env.local.
 * There is no built-in fallback on purpose: a wrong address should fail visibly.
 */
export const API_BASE_URL = String(import.meta.env.VITE_SCRAPPER_URL || '').trim().replace(/\/+$/, '')

export const isApiConfigured = /^https?:\/\//i.test(API_BASE_URL)
