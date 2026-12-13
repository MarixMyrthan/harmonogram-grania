import { useEffect, useState } from 'react'
import { hasScheduleWidget, isIosWidget, widgetAvailable, pinWidget, setWidgetDate, clearWidget } from '../lib/scheduleWidget'

export function WidgetSettings({ day }: { day?: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [available, setAvailable] = useState(!isIosWidget)
  useEffect(() => {
    let active = true
    if (hasScheduleWidget) void widgetAvailable().then(value => { if (active) setAvailable(value) }).catch(() => { if (active) setAvailable(false) })
    return () => { active = false }
  }, [])
  if (!hasScheduleWidget) return null
  const run = async (action: 'date' | 'pin' | 'clear') => {
    setBusy(true)
    setMessage('')
    try {
      if (action === 'date' && day) {
        await setWidgetDate(day)
        setMessage('Data zapisana. System odświeży widżet; dodaj go z ekranu głównego, jeśli jeszcze go nie ma.')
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
    {isIosWidget && !available && <p>Widżet wymaga podpisu i skonfigurowanej grupy aplikacji Apple (App Group).</p>}
    <div className="mobile-status-row">
      {day ? <button className="secondary-button compact" type="button" disabled={busy || !available} onClick={() => void run('date')}>Pokaż tę datę w widżecie</button> : <>
        <button className="secondary-button compact" type="button" disabled={busy || !available} onClick={() => void run('pin')}>{isIosWidget ? 'Jak dodać widżet' : 'Dodaj widżet'}</button>
        <button className="text-button" type="button" disabled={busy || !available} onClick={() => void run('clear')}>Wyczyść datę</button>
      </>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>
}
