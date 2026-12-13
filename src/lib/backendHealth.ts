// Public, read-only checks. No session, credentials beyond the existing publishable
// key, or private application data are sent by the probe.
export type BackendState = 'unknown' | 'ready' | 'offline' | 'paused' | 'unavailable'
export const BACKEND_RECOVERED_EVENT = 'harmonogram:backend-recovered'
export const DISCORD_SUPPORT_URL = 'https://discord.com/users/310808683414159360'
export function failureFromStatus(status: number): BackendState | null {
  if (status === 540) return 'paused'
  if (status === 402 || status >= 500) return 'unavailable'
  return null
}
export function failureFromNetwork(online: boolean): BackendState {
  return online ? 'unavailable' : 'offline'
}
let state: BackendState = 'unknown'
const listeners = new Set<() => void>()
export function getBackendState() { return state }
export function subscribeBackend(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function publish(next: BackendState) {
  if (next === state) return
  const recovered = next === 'ready' && ['offline','paused','unavailable'].includes(state)
  state = next
  for (const listener of listeners) listener()
  if (recovered) window.dispatchEvent(new Event(BACKEND_RECOVERED_EVENT))
}
export function markOffline() { publish('offline') }

// Observe real SDK calls without consuming responses, altering credentials or retrying writes.
export async function monitoredBackendFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    const response = await fetch(input, init)
    const failure = failureFromStatus(response.status)
    if (failure) publish(navigator.onLine ? failure : 'offline')
    return response
  } catch (error) {
    const aborted = init?.signal?.aborted || (typeof Request !== 'undefined' && input instanceof Request && input.signal.aborted)
    if (!aborted && !(error instanceof Error && error.name === 'AbortError')) publish(failureFromNetwork(navigator.onLine))
    throw error
  }
}
let inFlight: Promise<BackendState> | null = null
export function checkBackend(url: string, key: string): Promise<BackendState> {
  if (inFlight) return inFlight
  if (!navigator.onLine) { publish('offline'); return Promise.resolve('offline') }
  inFlight = (async () => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 12000)
    try {
      const base = url.replace(/\/+$/, '')
      // Auth + database gateway: do not download participant records.
      const responses = await Promise.all([
        fetch(base + '/auth/v1/health', { headers: { apikey: key }, cache: 'no-store', signal: controller.signal }),
        fetch(base + '/rest/v1/profiles?select=id&limit=0', { headers: { apikey: key }, cache: 'no-store', signal: controller.signal }),
      ])
      const failure = responses.some(r => r.status === 540) ? 'paused' :
        responses.some(r => failureFromStatus(r.status) || r.status === 404) ? 'unavailable' : 'ready'
      // A 401/403 from an unauthenticated read is not proof of an outage.
      publish(navigator.onLine ? failure : 'offline')
    } catch { publish(failureFromNetwork(navigator.onLine)) }
    finally { window.clearTimeout(timer); inFlight = null }
    return state
  })()
  return inFlight
}
