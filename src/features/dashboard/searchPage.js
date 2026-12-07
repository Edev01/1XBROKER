import { API_BASE_URL } from '../../config'
import { mlSearchApi, propertyApi } from '../../api'
import { normalizeFilterProperty, normalizeMLResult, parseMLSearchResults } from '../../utils/searchResults'

const firstNumber = (...values) => {
  const found = values.find((v) => v != null && Number.isFinite(Number(v)))
  return found == null ? null : Number(found)
}

const TIMEOUT_MS = 60000

/** Gives up on a request that gets no answer, and cancels it so the server isn't left with a pile of them. */
const withTimeout = (run) => {
  const controller = new AbortController()
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('The server took too long to answer.'))
      controller.abort()
    }, TIMEOUT_MS)
  })
  return Promise.race([run(controller.signal), limit]).finally(() => clearTimeout(timer))
}

/** What went wrong, in words the agent can act on or pass to an admin. */
export const explainError = (err) => {
  if (err?.status === 402) return 'Your subscription needs to be paid before listings can load.'
  if (err instanceof TypeError) return `Datalou can't reach its server (${new URL(API_BASE_URL).host}). The server may be off, or its address may have changed.`
  return err?.message || 'The server did not return your listings.'
}

const requestPage = async (filters, signal) => {
  const request = { status: 'ALL', sortBy: 'Newest First', ...filters }
  const res = await mlSearchApi.dashboardSearch(request, { signal }).catch((err) => {
    if (signal.aborted || err.status === 401 || err.status === 402) throw err
    return propertyApi.filterProperties(request, { signal })
  })
  const found = parseMLSearchResults(res)
  const raw = found.length ? found : res?.data?.properties || res?.properties || []
  const map = found.length ? normalizeMLResult : normalizeFilterProperty
  return {
    // `time` is NaN when the server gave no date. Such rows are never counted as new.
    items: raw.map((item, i) => ({
      property: map(item, i),
      time: new Date(item.created_at || item.createdAt || NaN).getTime(),
      // As the server sent them. The card shape fills gaps with defaults, which must not be counted.
      type: String(item.property_type || item.propertyType || ''),
      purpose: String(item.purpose || item.transaction_type || '').toUpperCase(),
    })),
    total: firstNumber(res?.totalMatched, res?.count, res?.data?.totalMatched, res?.data?.total, res?.total),
    cursor: (res?.hasMore === true || res?.data?.hasMore === true) ? Number(res?.nextCursor ?? res?.data?.nextCursor) || null : null,
  }
}

/** One page of listings, newest first. Uses the same two endpoints, in the same order, as Search. */
export const searchPage = (filters) => withTimeout((signal) => requestPage(filters, signal))
