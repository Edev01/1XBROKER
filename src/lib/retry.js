const WAITS_MS = [700, 2000]

/** No answer, a server fault or "too busy" can pass on its own. A refusal, such as a bad request, won't. */
export const isTemporary = (err) => {
  if (err?.name === 'AbortError') return false
  const status = Number(err?.status) || 0
  return status < 400 || status >= 500 || status === 408 || status === 429
}

/** Runs a request again after a temporary failure. Only for requests that read and change nothing. */
export const withRetry = async (run) => {
  for (const wait of WAITS_MS) {
    try {
      return await run()
    } catch (err) {
      if (!isTemporary(err)) throw err
      await new Promise((resolve) => { setTimeout(resolve, wait) })
    }
  }
  return run()
}
