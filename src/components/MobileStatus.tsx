import { NativeLockSettings } from './NativeAppLock'
import { hapticsEnabled, setHapticsEnabled, successHaptic } from '../lib/haptics'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { NATIVE_RESUME_EVENT } from '../lib/nativeLifecycle'

const repository = 'MarixMyrthan/harmonogram-grania'
const assetName = 'Harmonogram-Grania.apk'
const releasesPage = 'https://github.com/' + repository + '/releases'
const isNative = Capacitor.isNativePlatform()
const isAndroid = isNative && Capacitor.getPlatform() === 'android'
const CHECK_INTERVAL = 6 * 60 * 60 * 1000

type Release = { tag_name?: string; draft?: boolean; prerelease?: boolean; assets?: { name?: string }[] }

function versionParts(value: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value)
  return match ? match.slice(1).map(Number) : null
}

function newer(candidate: string, current: string) {
  const a = versionParts(candidate), b = versionParts(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i]
  }
  return false
}

// Keep the update checker mounted with the calendar, not just while settings are open.
export function useMobileStatus() {
  const [haptics, setHaptics] = useState(hapticsEnabled)
  const [online, setOnline] = useState(navigator.onLine)
  const [version, setVersion] = useState('')
  const [update, setUpdate] = useState('')
  const [message, setMessage] = useState('')
  const [checking, setChecking] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const lastCheck = useRef(0)

  useEffect(() => {
    if (!isNative) return
    const refresh = () => setOnline(navigator.onLine)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener(NATIVE_RESUME_EVENT, refresh)
    let active = true
    void App.getInfo().then(info => { if (active) setVersion(info.version) }).catch(() => {})
    return () => {
      active = false
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener(NATIVE_RESUME_EVENT, refresh)
      controller.current?.abort()
      controller.current = null
    }
  }, [])

  const check = useCallback(async (manual = false) => {
    if (!isAndroid || !version || !navigator.onLine || controller.current) return
    if (!manual && Date.now() - lastCheck.current < CHECK_INTERVAL) return
    const request = new AbortController()
    controller.current = request
    setChecking(true)
    if (manual) setMessage('')
    const timeout = window.setTimeout(() => request.abort(), 15000)
    try {
      const response = await fetch('https://api.github.com/repos/' + repository + '/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
        signal: request.signal,
        cache: 'no-store',
      })
      if (controller.current !== request) return
      if (response.status === 404) {
        setUpdate('')
        if (manual) setMessage('Nie opublikowano jeszcze podpisanej wersji.')
        lastCheck.current = Date.now()
        return
      }
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const release: Release = await response.json()
      if (controller.current !== request) return
      const tag = release.tag_name || ''
      const candidate = tag.startsWith('android-v') ? tag.slice(9) : ''
      if (release.draft || release.prerelease || !versionParts(candidate) || !release.assets?.some(a => a.name === assetName)) {
        setUpdate('')
        if (manual) setMessage('Brak zgodnego wydania Android.')
      } else if (newer(candidate, version)) {
        setUpdate(candidate)
        setMessage('')
      } else {
        setUpdate('')
        if (manual) setMessage('Masz aktualną wersję.')
      }
      lastCheck.current = Date.now()
    } catch {
      if (manual && controller.current === request) setMessage('Nie udało się sprawdzić aktualizacji.')
    } finally {
      window.clearTimeout(timeout)
      if (controller.current === request) {
        controller.current = null
        setChecking(false)
      }
    }
  }, [version])

  useEffect(() => {
    if (!isAndroid || !online || !version) return
    void check()
    const refresh = () => void check()
    window.addEventListener(NATIVE_RESUME_EVENT, refresh)
    return () => window.removeEventListener(NATIVE_RESUME_EVENT, refresh)
  }, [check, online, version])

  const offlineNotice = isNative && !online ? (
    <p className="mobile-offline" role="status">Brak połączenia. Wyświetlane dane mogą być nieaktualne. Zapis wymaga internetu.</p>
  ) : null
  const settings = isNative ? (
    <div className="mobile-settings">
      <label className="mobile-haptics">
        <input type="checkbox" checked={haptics} onChange={event => {
          const enabled = event.target.checked
          setHapticsEnabled(enabled)
          setHaptics(enabled)
          if (enabled) successHaptic()
        }} />
        Wibracje przy zapisie i JACKPOT
      </label>
      <NativeLockSettings />
    </div>
  ) : null

  const updatePanel = isNative ? (
    <div className="mobile-status mobile-update-panel">
      <p>Zainstalowana wersja: <strong>{version || 'Odczytywanie…'}</strong></p>
      {isAndroid ? <>
        <button type="button" className="secondary-button" disabled={!online || checking || !version} onClick={() => void check(true)}>
          {checking ? 'Sprawdzanie…' : 'Sprawdź aktualizacje'}
        </button>
        {!online && <p role="status">Brak połączenia z internetem.</p>}
        {message && <p role="status">{message}</p>}
        {update && (
          <div className="mobile-update" role="status">
            <strong>Dostępna wersja {update}</strong>
            <button className="secondary-button compact" type="button" onClick={() => void Browser.open({ url: releasesPage }).catch(() => setMessage('Nie udało się otworzyć GitHub Releases.'))}>Pobierz z GitHub</button>
          </div>
        )}
      </> : <p>Kanał dystrybucji iOS nie został jeszcze skonfigurowany. Sprawdzanie aktualizacji będzie dostępne po jego uruchomieniu.</p>}
    </div>
  ) : null
  return { settings, updatePanel, offlineNotice, updateAvailable: isAndroid && Boolean(update) }
}
