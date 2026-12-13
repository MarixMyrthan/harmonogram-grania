import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { supabase } from '../lib/supabase'
import { toDateKey, longDateLabel } from '../lib/date'
import { readOwnOffline, saveOwnOffline, clearOwnOffline } from '../lib/ownOfflineStorage'
import { type OwnSnapshot, type OwnDay, SNAPSHOT_TTL } from '../lib/offlineSnapshot'
import { useNativeOnline } from '../lib/nativeOnline'

const statusLabels = { available: 'Pasuje mi', unsure: 'Jeszcze nie wiem', unavailable: 'Nie da rady' }
export function OwnOffline({ owner, fullScreen = false }: { owner: string; fullScreen?: boolean }) {
  const online = useNativeOnline()
  const [snapshot, setSnapshot] = useState<OwnSnapshot | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const live = useRef(false)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    live.current = true
    let cancelled = false
    void readOwnOffline(owner).then(value => { if (!cancelled) { setSnapshot(value); setReady(true) } }).catch(() => {
      if (!cancelled) { setMessage('Nie udało się odczytać kopii offline.'); setReady(true) }
    })
    return () => { cancelled = true; live.current = false }
  }, [owner])

  useEffect(() => {
    if (!snapshot) return
    const delay = Math.max(0, snapshot.savedAt + SNAPSHOT_TTL - Date.now())
    const timer = window.setTimeout(() => setSnapshot(null), delay)
    return () => window.clearTimeout(timer)
  }, [snapshot])

  const save = async () => {
    if (!online || busy || !ready) return
    setBusy(true)
    setMessage('')
    try {
      const today = new Date()
      const end = new Date(today)
      end.setDate(end.getDate() + 89)
      // Only current user's dates and statuses, no names, notes or group data.
      const { data, error } = await supabase.from('availability').select('day,status')
        .eq('user_id', owner).gte('day', toDateKey(today)).lte('day', toDateKey(end)).order('day').limit(100)
      if (error) throw error
      const { data: sessionData } = await supabase.auth.getSession()
      if (!live.current || sessionData.session?.user.id !== owner) return
      const value: OwnSnapshot = { owner, savedAt: Date.now(), days: (data || []) as OwnDay[] }
      await saveOwnOffline(value)
      if (!live.current) return
      if (live.current) { setSnapshot(value); setMessage('Kopia zapisana na 24 godziny.') }
    } catch { if (live.current) setMessage('Nie udało się zapisać kopii offline.') }
    finally { if (live.current) setBusy(false) }
  }
  const remove = async () => {
    setBusy(true)
    try { await clearOwnOffline(); setSnapshot(null); setMessage('Kopia usunięta.') }
    catch { setMessage('Nie udało się usunąć kopii.') }
    finally { setBusy(false) }
  }
  if (!Capacitor.isNativePlatform()) return null
  return (
    <section className={fullScreen ? 'auth-card own-offline' : 'own-offline'}>
      <strong>Moje terminy offline</strong>
      <p>Zapisz wyłącznie własne odpowiedzi na najbliższe 90 dni. Szyfrowana kopia jest ważna 24 godziny; nie zawiera czatu ani danych grupy.</p>
      {!fullScreen && <div className="mobile-status-row">
        <button type="button" className="secondary-button compact" disabled={!online || busy || !ready} onClick={() => void save()}>Zapisz / odśwież kopię</button>
        {snapshot && <button type="button" className="text-button" disabled={busy} onClick={() => void remove()}>Usuń kopię</button>}
      </div>}
      {snapshot && <p>Stan z {new Date(snapshot.savedAt).toLocaleString('pl-PL')}. Nie potwierdza dostępności grupy.</p>}
      {snapshot && (fullScreen || !online) && (
        snapshot.days.length ? <ul>{snapshot.days.map(item => <li key={item.day}>{longDateLabel(item.day)} — {statusLabels[item.status]}</li>)}</ul> : <p>Brak własnych odpowiedzi w zapisanym okresie.</p>
      )}
      {fullScreen && !ready && <p>Odczytywanie kopii…</p>}
      {fullScreen && ready && !snapshot && <p>Brak ważnej kopii. Połącz się z internetem, aby pobrać dane.</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
