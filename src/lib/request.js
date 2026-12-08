import { API_BASE_URL } from '../config'

/** `fetch` for the Datalou server. When nothing answers, the error says which server was tried. */
export const request = async (url, options) => {
  try {
    return await fetch(url, options)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    const reason = navigator.onLine === false
      ? 'You are offline. Check your internet connection.'
      : `Datalou can't reach its server (${new URL(API_BASE_URL).host}). The server may be off, or its address may have changed.`
    throw new Error(reason, { cause: err })
  }
}
