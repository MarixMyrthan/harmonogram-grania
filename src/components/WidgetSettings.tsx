import { useState } from 'react'
import { hasScheduleWidget, pinWidget, setWidgetDate, clearWidget } from '../lib/scheduleWidget'

export function WidgetSettings({ day }: { day?: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!hasScheduleWidget) return null
  const run = async (action: 'date' | 'pin' | 'clear') => {
    setBusy(true)
    setMessage('')
    try {
      if (action === 'date' && day) {
        await setWidgetDate(day)
        setMessage('Data zapisana w widżecie. Jeśli go nie ma, dodaj go z ustawień mobilnych lub ekranu głównego.')
      } else if (action === 'pin') {
        const { requested } = await pinWidget()
        setMessage(requested ? 'Potwierdź dodanie widżetu w systemowym oknie.' : 'Dodaj widżet Harmonogram ręcznie z menu widżetów ekranu głównego.')
      } else if (action === 'clear') {
        await clearWidget()
        setMessage('Data usunięta z widżetu.')
      }
    } catch { setMessage('Nie udało się zmienić widżetu.') }
    finally { setBusy(false) }
  }
  return <section className="widget-settings">
    <strong>Widżet ekranu głównego</strong>
    <p>Data jest widoczna poza aplikacją, także bez odblokowania jej biometrią. Nie synchronizuje się z grupą.</p>
    <div className="mobile-status-row">
      {day ? <button className="secondary-button compact" type="button" disabled={busy} onClick={() => void run('date')}>Pokaż tę datę w widżecie</button> : <>
        <button className="secondary-button compact" type="button" disabled={busy} onClick={() => void run('pin')}>Dodaj widżet</button>
        <button className="text-button" type="button" disabled={busy} onClick={() => void run('clear')}>Wyczyść datę</button>
      </>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>
}
