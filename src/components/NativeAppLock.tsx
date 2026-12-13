import { clearWidget } from '../lib/scheduleWidget'
import { clearOwnOffline } from '../lib/ownOfflineStorage'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { App } from '@capacitor/app'
import { BiometricAuth, AndroidBiometryStrength } from '@aparajita/capacitor-biometric-auth'
import { Fingerprint, LockKeyhole } from 'lucide-react'
import { supabase } from '../lib/supabase'

const native = Capacitor.isNativePlatform()
const KEY = 'harmonogram:app-lock'
function readEnabled() { return native && localStorage.getItem(KEY) === 'on' }

async function authenticate() {
  const info = await BiometricAuth.checkBiometry()
  if (!info.strongBiometryIsAvailable && !info.deviceIsSecure) throw new Error('Najpierw skonfiguruj blokadę telefonu.')
  await BiometricAuth.authenticate({
    reason: 'Potwierdź dostęp do harmonogramu.',
    cancelTitle: 'Anuluj',
    allowDeviceCredential: true,
    iosFallbackTitle: 'Użyj kodu telefonu',
    androidTitle: 'Odblokuj harmonogram',
    androidBiometryStrength: AndroidBiometryStrength.strong,
    androidConfirmationRequired: true,
  })
}

type LockSettings = { enabled: boolean; busy: boolean; change: (enabled: boolean) => Promise<void>; message: string; lock: () => void }
const LockContext = createContext<LockSettings | null>(null)

export function NativeAppLock({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(readEnabled)
  const [locked, setLocked] = useState(readEnabled)
  const [hasOpened, setHasOpened] = useState(() => !readEnabled())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const prompt = useRef(false)
  const enabledRef = useRef(enabled)

  useEffect(() => {
    if (!native) return
    let disposed = false
    let handle: PluginListenerHandle | undefined
    void App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && enabledRef.current && !prompt.current) setLocked(true)
    }).then(h => {
      if (disposed) return h.remove()
      handle = h
    }).catch(() => {})
    const onVisibility = () => {
      if (document.hidden && enabledRef.current && !prompt.current) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (handle) void handle.remove().catch(() => {})
    }
  }, [])

  const request = useCallback(async (action: 'unlock' | 'enable' | 'disable') => {
    if (!native || prompt.current) return
    prompt.current = true
    setBusy(true)
    setMessage('')
    try {
      await authenticate()
      if (action !== 'unlock') {
        const value = action === 'enable'
        localStorage.setItem(KEY, value ? 'on' : 'off')
        enabledRef.current = value
        setEnabled(value)
      }
      setHasOpened(true)
      setLocked(false)
    } catch {
      setMessage('Nie udało się potwierdzić tożsamości. Spróbuj ponownie lub użyj kodu blokady telefonu.')
    } finally {
      prompt.current = false
      setBusy(false)
      if (document.hidden && enabledRef.current) setLocked(true)
    }
  }, [])

  const recover = async () => {
    if (busy || prompt.current || !window.confirm('Wylogować zapisane konto? Do ponownego wejścia będzie potrzebny kod gracza i PIN.')) return
    prompt.current = true
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      await Promise.allSettled([clearWidget(), clearOwnOffline()])
      // The lock is independent of the server PIN; recovery cannot reveal
      // the previous session without reauthentication.
      localStorage.setItem(KEY, 'off')
      enabledRef.current = false
      setEnabled(false)
      setHasOpened(true)
      setLocked(false)
    } catch {
      setMessage('Nie udało się wylogować. Sprawdź połączenie i spróbuj ponownie.')
    } finally {
      prompt.current = false
      setBusy(false)
    }
  }

  if (!native) return <>{children}</>
  return (
    <LockContext.Provider value={{
      enabled, busy, change: value => request(value ? 'enable' : 'disable'),
      message, lock: () => { if (enabledRef.current) { setMessage(''); setLocked(true) } },
    }}>
      {hasOpened && <div className={locked ? 'native-locked-content' : undefined} hidden={locked} inert={locked}>{children}</div>}
      {locked && (
        <main className="auth-page native-lock-screen">
          <section className="auth-card" aria-labelledby="native-lock-title">
            <div className="brand-icon"><LockKeyhole size={32} /></div>
            <h1 id="native-lock-title">Harmonogram zablokowany</h1>
            <p className="auth-lead">Potwierdź tożsamość za pomocą biometrii lub blokady telefonu.</p>
            <button type="button" className="primary-button" disabled={busy} onClick={() => void request('unlock')}><Fingerprint size={19} /> Odblokuj</button>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void recover()}>Wyloguj i zaloguj się ponownie</button>
            {message && <p className="form-message" role="status">{message}</p>}
          </section>
        </main>
      )}
    </LockContext.Provider>
  )
}

export function NativeLockSettings() {
  const lock = useContext(LockContext)
  if (!lock) return null
  return (
    <div className="native-lock-settings">
      <label className="mobile-haptics">
        <input type="checkbox" checked={lock.enabled} disabled={lock.busy} onChange={event => void lock.change(event.target.checked)} />
        Blokada aplikacji (biometria lub kod telefonu)
      </label>
      {lock.enabled && <button className="text-button" type="button" onClick={lock.lock}>Zablokuj teraz</button>}
      {lock.message && <p role="status">{lock.message}</p>}
    </div>
  )
}
