import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { emptyPushPreferences, type PushPreferences } from '../lib/pushPreferences'
import { localPushRegistration, pushAvailable, refreshPushRegistration, savePushPreferences } from '../lib/nativePush'
import { NATIVE_RESUME_EVENT } from '../lib/nativeLifecycle'
import { useNativeOnline } from '../lib/nativeOnline'

const categories: { key: keyof PushPreferences; label: string }[] = [
  { key: 'chat', label: 'Nowe wiadomości czatu' },
  { key: 'jackpot', label: 'JACKPOT' },
  { key: 'ideas', label: 'Nowe propozycje' },
]
export function PushSettings({ owner }: { owner: string }) {
  const initial = localPushRegistration()
  const [preferences, setPreferences] = useState<PushPreferences>(() =>
    initial?.owner === owner ? initial.preferences : emptyPushPreferences())
  const [record, setRecord] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const online = useNativeOnline()
  const editing = useRef(false)
  useEffect(() => {
    if (!pushAvailable) return
    let disposed = false
    const refresh = () => {
      if (editing.current) return
      void refreshPushRegistration(owner).then(value => {
        if (!disposed) setRecord(value)
      }).catch(() => {
        if (!disposed) { setRecord(localPushRegistration()); setMessage('Nie udało się odświeżyć rejestracji push.') }
      })
    }
    refresh()
    window.addEventListener(NATIVE_RESUME_EVENT, refresh)
    return () => { disposed = true; window.removeEventListener(NATIVE_RESUME_EVENT, refresh) }
  }, [owner])
  if (!Capacitor.isNativePlatform()) return null
  const apply = async (value: PushPreferences) => {
    if (busy || !online) return
    editing.current = true
    setBusy(true)
    setMessage('')
    try {
      const confirmed = await savePushPreferences(owner, value)
      setRecord(confirmed)
      setPreferences(confirmed?.preferences ?? emptyPushPreferences())
      setMessage(confirmed ? 'Serwer potwierdził rejestrację. Dostarczenie wymaga działającego nadawcy.' : 'Powiadomienia wyłączone.')
    } catch (error) {
      setRecord(localPushRegistration())
      setMessage(error instanceof Error ? error.message : 'Nie udało się zmienić ustawień.')
    } finally { editing.current = false; setBusy(false) }
  }
  const foreign = Boolean(record && record.owner !== owner)
  return <section className="widget-settings">
    <strong>Powiadomienia push</strong>
    {!pushAvailable ? <p>{Capacitor.getPlatform() === 'ios' ? 'Push APNs niedostępne w tej kompilacji. Lokalne przypomnienia działają niezależnie.' : 'Niedostępne w tej kompilacji. Lokalne przypomnienia działają niezależnie.'}</p> : <>
      <p>Wybierz kategorie. Treść powiadomień jest neutralna, ale może być widoczna poza aplikacją.</p>
      {foreign && <p role="status">Pozostała rejestracja poprzedniego konta. Zaloguj się na nie i wyłącz push.</p>}
      {categories.map(({key,label}) => <label className="mobile-haptics" key={key}>
        <input type="checkbox" checked={preferences[key]} disabled={busy || foreign}
          onChange={event => setPreferences(value => ({...value,[key]:event.target.checked}))} /> {label}
      </label>)}
      <div className="mobile-status-row">
        <button type="button" className="secondary-button compact" disabled={busy || !online || foreign}
          onClick={() => void apply(preferences)}>Zapisz zgody</button>
        <button type="button" className="text-button" disabled={busy || !online || foreign}
          onClick={() => void apply(emptyPushPreferences())}>Wyłącz wszystkie</button>
      </div>
      {record?.owner === owner && <p>{record.confirmedAt ? 'Zarejestrowano: ' + new Date(record.confirmedAt).toLocaleString('pl-PL') : 'Rejestracja niepotwierdzona. Ponów zapis lub wyłącz wszystkie.'}</p>}
      {message && <p role="status">{message}</p>}
    </>}
  </section>
}
