// Android FCM HTTP v1 transport. Trusted server only, never imported by the app.
// No credentials, real network calls or automatic registration at import.
const categories = Object.freeze({
  chat: 'Nowe powiadomienie czatu.',
  jackpot: 'Nowe zdarzenie JACKPOT.',
  ideas: 'Nowe powiadomienie o propozycjach.',
})
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function buildAndroidMessage({ token, category, eventId, expiresAt }, title, now = Date.now()) {
  if (!Object.hasOwn(categories, category) || !uuid.test(eventId) ||
      typeof token !== 'string' || token.length < 1 || token.length > 4096 ||
      /[\s\p{Cc}]/u.test(token) || typeof title !== 'string' || !title) throw new Error('Invalid push message')
  const ttl = Math.min(600, Math.floor((Date.parse(expiresAt) - now) / 1000))
  if (!Number.isFinite(ttl) || ttl <= 0) return null
  return {
    message: {
      token,
      notification: { title, body: categories[category] },
      data: { category, eventId },
      android: {
        ttl: ttl + 's',
        priority: 'NORMAL',
        notification: { tag: eventId, visibility: 'PRIVATE' },
      },
    },
  }
}

export function retrySeconds(attempt, retryAfter, now = Date.now(), random = Math.random) {
  let requested = 0
  if (typeof retryAfter === 'string') {
    if (/^\d+$/.test(retryAfter)) requested = Number(retryAfter)
    else requested = Math.ceil((Date.parse(retryAfter) - now) / 1000)
  }
  if (!Number.isFinite(requested) || requested < 0) requested = 0
  const backoff = 60 * 2 ** Math.max(0, Math.min(4, attempt - 1))
  return Math.min(86400, Math.max(backoff, requested) + Math.floor(random() * 15))
}

export async function sendAndroidPush(options, delivery, attempt, fetcher = fetch) {
  const { projectId, accessToken, title } = options
  if (typeof projectId !== 'string' || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId) ||
      typeof accessToken !== 'string' || !accessToken || /[\r\n]/.test(accessToken)) {
    throw new Error('Missing FCM server configuration')
  }
  const body = buildAndroidMessage(delivery, title)
  if (!body) return { result: 'cancelled' }
  let response
  try {
    response = await fetcher('https://fcm.googleapis.com/v1/projects/' + projectId + '/messages:send', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    return { result: 'retry', retrySeconds: retrySeconds(attempt) }
  }
  if (response.ok) return { result: 'sent' }
  let errorCode
  try {
    const data = await response.json()
    errorCode = data?.error?.details?.find(d =>
      d['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError')?.errorCode
  } catch { /* No raw provider response is returned or logged. */ }
  if (response.status === 404 && errorCode === 'UNREGISTERED') return { result: 'unregistered' }
  if (response.status === 429 || response.status >= 500) {
    return { result: 'retry', retrySeconds: retrySeconds(attempt, response.headers.get('Retry-After')) }
  }
  // Auth/configuration/invalid request: do not invalidate a device just because
  // a generic 400, 401, 403 or 404 was returned.
  return { result: 'failed' }
}
