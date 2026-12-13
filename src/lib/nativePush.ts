import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { supabase } from './supabase'
import { readPushRegistration, wantsPush, type PushPreferences, type PushRegistration } from './pushPreferences'

// The official native plugin is deliberately absent from ordinary builds.
// Only explicitly provisioned staging builds may use this bridge.
type Permission = { receive: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }
interface PushBridge {
  checkPermissions(): Promise<Permission>
  requestPermissions(): Promise<Permission>
  register(): Promise<void>
  unregister(): Promise<void>
  addListener(event: 'registration', listener: (event: { value: string }) => void): Promise<PluginListenerHandle>
  addListener(event: 'registrationError', listener: (event: { error: string }) => void): Promise<PluginListenerHandle>
}
const push = registerPlugin<PushBridge>('PushNotifications')
const KEY = 'harmonogram:push-registration-v1'
const platform = Capacitor.getPlatform()
export const pushAvailable = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PushNotifications') &&
  ((platform === 'android' && import.meta.env.VITE_PUSH_ANDROID_ENABLED === 'true') ||
   (platform === 'ios' && import.meta.env.VITE_PUSH_IOS_ENABLED === 'true'))
const REFRESH_INTERVAL = 24 * 60 * 60 * 1000
let tail: Promise<unknown> = Promise.resolve()
function ordered<T>(work: () => Promise<T>): Promise<T> {
  const operation = tail.then(work)
  tail = operation.catch(() => {})
  return operation
}
export function localPushRegistration(): PushRegistration | null {
  return Capacitor.isNativePlatform() ? readPushRegistration(localStorage.getItem(KEY)) : null
}
function store(value: PushRegistration) {
  // No FCM or APNs token is persisted in WebView storage.
  localStorage.setItem(KEY, JSON.stringify(value))
}
async function checkOwner(owner: string) {
  const { data, error } = await supabase.auth.getSession()
  if (error || data.session?.user.id !== owner) throw new Error('Zaloguj się ponownie.')
}
async function obtainToken(): Promise<string> {
  const handles: PluginListenerHandle[] = []
  let timeout: number | undefined
  let resolveToken!: (token: string) => void
  let rejectToken!: (error: Error) => void
  const received = new Promise<string>((resolve, reject) => { resolveToken = resolve; rejectToken = reject })
  // Listener installation can itself fail before the token promise is awaited.
  void received.catch(() => {})
  try {
    handles.push(await push.addListener('registration', event => resolveToken(event.value)))
    handles.push(await push.addListener('registrationError', () => rejectToken(new Error('Nie udało się uzyskać tokenu urządzenia.'))))
    timeout = window.setTimeout(() => rejectToken(new Error('Brak odpowiedzi usługi powiadomień.')), 20000)
    void push.register().catch(() => rejectToken(new Error('Nie udało się zarejestrować urządzenia.')))
    const token = await received
    if (typeof token !== 'string' || token.length < 1 || token.length > 4096 || /[\s\p{Cc}]/u.test(token)) {
      throw new Error('Nieprawidłowy token urządzenia.')
    }
    if (platform === 'ios' && !/^(?:[0-9a-f]{2}){16,256}$/i.test(token)) throw new Error('Nieprawidłowy token APNs.')
    return token
  } finally {
    if (timeout !== undefined) window.clearTimeout(timeout)
    await Promise.allSettled(handles.map(handle => handle.remove()))
  }
}

async function revoke(record: PushRegistration) {
  await checkOwner(record.owner)
  const { error } = await supabase.rpc('unregister_push_device', { p_installation_id: record.installationId })
  if (error) throw new Error('Nie udało się wyłączyć powiadomień na serwerze.')
  if (pushAvailable) await push.unregister().catch(() => {})
  localStorage.removeItem(KEY)
}

async function configure(owner: string, preferences: PushPreferences, prompt: boolean) {
  if (!pushAvailable || !navigator.onLine) throw new Error('Powiadomienia push wymagają skonfigurowanej aplikacji i połączenia.')
  await checkOwner(owner)
  const previous = localPushRegistration()
  if (previous && previous.owner !== owner) throw new Error('Urządzenie ma rejestrację poprzedniego konta. Wyłącz ją na poprzednim koncie przed zmianą.')
  if (!wantsPush(preferences)) {
    if (previous) await revoke(previous)
    return null
  }
  let permission = await push.checkPermissions()
  if (prompt && (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale')) {
    permission = await push.requestPermissions()
  }
  if (permission.receive !== 'granted') {
    if (previous) await revoke(previous)
    throw new Error('Zezwól na powiadomienia w ustawieniach telefonu.')
  }
  const record: PushRegistration = {
    owner, installationId: previous?.installationId ?? crypto.randomUUID(),
    preferences: { ...preferences }, confirmedAt: 0,
  }
  // Persist the installation ID before RPC so a partial registration can be revoked.
  store(record)
  const token = await obtainToken()
  await checkOwner(owner)
  const { error } = await supabase.rpc('register_push_device', {
    p_installation_id: record.installationId, p_platform: platform, p_token: token,
    p_chat: preferences.chat, p_jackpot: preferences.jackpot, p_ideas: preferences.ideas,
  })
  if (error) throw new Error('Serwer nie potwierdził rejestracji powiadomień.')
  const confirmed = { ...record, confirmedAt: Date.now() }
  store(confirmed)
  return confirmed
}
export function savePushPreferences(owner: string, preferences: PushPreferences) {
  return ordered(() => configure(owner, preferences, true))
}
export function refreshPushRegistration(owner: string) {
  return ordered(async () => {
    const record = localPushRegistration()
    if (!pushAvailable || !navigator.onLine || !record || record.owner !== owner ||
        !record.confirmedAt || Date.now() - record.confirmedAt < REFRESH_INTERVAL) return record
    return configure(owner, record.preferences, false)
  })
}

// Preserve ordinary logout in non-push builds. For a failed revocation, require
// an explicit choice; do not silently discard the installation record.
export function signOutWithPush(scope: 'global' | 'local' = 'global') {
  return ordered(async () => {
    const record = localPushRegistration()
    if (record) {
      try { await revoke(record) }
      catch {
        if (!window.confirm('Nie udało się odwołać rejestracji push. Powiadomienia mogą nadal przychodzić. Wyłącz je w ustawieniach systemowych. Wylogować mimo to?')) {
          return { error: new Error('Anulowano wylogowanie.') }
        }
        // Keep the record for revocation from the original account.
      }
    }
    return supabase.auth.signOut({ scope })
  })
}
export async function logoutFromCalendar(scope: 'global' | 'local' = 'global') {
  try {
    const { error } = await signOutWithPush(scope)
    if (error && error.message !== 'Anulowano wylogowanie.') window.alert('Nie udało się wylogować. Spróbuj ponownie.')
  } catch { window.alert('Nie udało się wylogować. Spróbuj ponownie.') }
}
