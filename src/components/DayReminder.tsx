import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Bell, BellOff } from 'lucide-react'
import { fromDateKey } from '../lib/date'

const isNative = Capacitor.isNativePlatform()
const title = 'Harmonogram grania'
const CHANNEL = 'day-reminders'

export function DayReminder({ day }: { day: string }) {
  // One reminder per calendar date per app installation.
  const id = Number(day.replaceAll('-', ''))
  const [time, setTime] = useState('18:00')
  const [exists, setExists] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isNative) return
    let active = true
    void LocalNotifications.getPending().then(({ notifications }) => {
      if (!active) return
      const pending = notifications.find(item => item.id === id)
      setExists(Boolean(pending))
      const at = pending?.schedule?.at
      if (at) {
        const date = new Date(at)
        if (!Number.isNaN(date.getTime())) {
          setTime(String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'))
        }
      }
    }).catch(() => { if (active) setMessage('Nie udało się odczytać przypomnienia.') })
    return () => { active = false }
  }, [id])

  const schedule = async () => {
    const [hours, minutes] = time.split(':').map(Number)
    const at = fromDateKey(day)
    at.setHours(hours, minutes, 0, 0)
    if (!time || Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      setMessage('Wybierz godzinę w przyszłości.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      let permission = await LocalNotifications.checkPermissions()
      if (permission.display !== 'granted') permission = await LocalNotifications.requestPermissions()
      if (permission.display !== 'granted') {
        setMessage('Zezwól na powiadomienia w ustawieniach telefonu.')
        return
      }
      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.createChannel({ id: CHANNEL, name: 'Przypomnienia o terminach', importance: 3 })
      }
      await LocalNotifications.schedule({ notifications: [{
        id, title, body: 'Sprawdź zaplanowany termin w aplikacji.',
        schedule: { at }, channelId: CHANNEL,
      }] })
      setExists(true)
      setMessage('Przypomnienie ustawione na ' + time + '. System może dostarczyć je z opóźnieniem.')
    } catch {
      setMessage('Nie udało się ustawić przypomnienia. Sprawdź ustawienia powiadomień.')
    } finally { setBusy(false) }
  }

  const cancel = async () => {
    setBusy(true)
    setMessage('')
    try {
      await LocalNotifications.cancel({ notifications: [{ id }] })
      setExists(false)
      setMessage('Przypomnienie usunięte.')
    } catch { setMessage('Nie udało się usunąć przypomnienia.') }
    finally { setBusy(false) }
  }

  if (!isNative) return null
  return (
    <section className="day-reminder" aria-label="Przypomnienie na tym telefonie">
      <strong><Bell size={17} /> Przypomnienie na tym telefonie</strong>
      <p>Dotyczy wybranego dnia, niezależnie od odpowiedzi uczestników.</p>
      <div className="day-reminder-actions">
        <label>Godzina <input aria-label="Godzina przypomnienia" type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
        <button type="button" className="secondary-button compact" disabled={busy || !time} onClick={() => void schedule()}>{exists ? 'Zmień' : 'Ustaw'}</button>
        {exists && <button type="button" className="secondary-button compact" disabled={busy} onClick={() => void cancel()}><BellOff size={16} /> Usuń</button>}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  )
}
