import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AlertTriangle, MessageCircle, RefreshCw } from 'lucide-react'
import { backendConfig } from '../lib/supabase'
import { checkBackend, DISCORD_SUPPORT_URL, getBackendState, markOffline, subscribeBackend } from '../lib/backendHealth'

export function BackendStatus({ children, openExternal }: { children: ReactNode; openExternal?: (url: string) => Promise<void> }) {
  const state = useSyncExternalStore(subscribeBackend, getBackendState)
  const [checking, setChecking] = useState(false)
  const [linkFailed, setLinkFailed] = useState(false)
  const blocked = state === 'offline' || state === 'paused' || state === 'unavailable'
  const retry = async () => {
    if (!backendConfig || checking) return
    setChecking(true)
    try { await checkBackend(backendConfig.url, backendConfig.key) }
    finally { setChecking(false) }
  }
  useEffect(() => {
    if (!backendConfig) return
    const config = backendConfig
    const check = () => { if (!document.hidden) void checkBackend(config.url, config.key) }
    check()
    window.addEventListener('online', check)
    window.addEventListener('offline', markOffline)
    const resume = () => { if (getBackendState() !== 'ready') check() }
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener('online', check)
      window.removeEventListener('offline', markOffline)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  useEffect(() => {
    if (!blocked || !backendConfig) return
    const config = backendConfig
    const timer = window.setInterval(() => {
      if (!document.hidden && navigator.onLine) void checkBackend(config.url, config.key)
    }, 60000)
    return () => window.clearInterval(timer)
  }, [blocked])
  return <>
    <div hidden={blocked} inert={blocked}>{children}</div>
    {blocked && <main className="center-page backend-status-page">
      <section className="status-card backend-status-card" aria-labelledby="backend-status-title">
        <AlertTriangle size={36} aria-hidden="true" />
        <h1 id="backend-status-title">{state === 'offline' ? 'Brak połączenia z internetem' : 'Harmonogram chwilowo niedostępny'}</h1>
        <p role="status">{state === 'offline'
          ? 'Sprawdź połączenie z internetem i spróbuj ponownie.'
          : state === 'paused'
            ? 'Supabase wstrzymał projekt. Administrator musi wznowić bazę danych.'
            : 'Nie można połączyć się z serwerem. Baza danych mogła zostać wstrzymana z powodu braku aktywności lub wystąpiła awaria.'}</p>
        <button className="secondary-button" type="button" disabled={checking} onClick={() => void retry()}>
          <RefreshCw size={17} className={checking ? 'spin' : undefined} /> {checking ? 'Sprawdzanie…' : 'Spróbuj ponownie'}
        </button>
        {state !== 'offline' && <>
          <a className="primary-button backend-contact" href={DISCORD_SUPPORT_URL} target="_blank" rel="noopener noreferrer"
            onClick={event => {
              if (!openExternal) return
              event.preventDefault()
              void openExternal(DISCORD_SUPPORT_URL).catch(() => setLinkFailed(true))
            }}>
            <MessageCircle size={18} /> Powiadom o problemie MarixMyrthan
          </a>
          <p>Discord: MarixMyrthan. Wyślij prywatną wiadomość, jeśli pozwalają na to ustawienia Discorda.</p>
          {linkFailed && <p role="alert">Nie udało się otworzyć Discorda. Skontaktuj się z MarixMyrthan bezpośrednio w Discordzie.</p>}
        </>}
        <small>Połączenie zostanie sprawdzone ponownie automatycznie, gdy aplikacja jest otwarta.</small>
      </section>
    </main>}
  </>
}
