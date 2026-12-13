import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { CalendarDays } from 'lucide-react'
import { calendarFile } from '../lib/calendarExport'

export function DayCalendarExport({ day }: { day: string }) {
  const [allDay, setAllDay] = useState(true)
  const [time, setTime] = useState('19:00')
  const [duration, setDuration] = useState(120)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!Capacitor.isNativePlatform()) return null

  const exportEvent = async () => {
    setBusy(true)
    setMessage('')
    try {
      const data = calendarFile(day, time, duration, allDay)
      const path = 'harmonogram-' + day + '.ics'
      const file = await Filesystem.writeFile({ path, data, directory: Directory.Cache, encoding: Encoding.UTF8 })
      await Share.share({ title: 'Eksport terminu do kalendarza', files: [file.uri], dialogTitle: 'Otwórz lub udostępnij plik kalendarza' })
      setMessage('Plik ICS przekazany do menu udostępniania. Wybierz kalendarz lub zapisz plik i zaimportuj go ręcznie.')
    } catch (error) {
      setMessage(error instanceof Error ? 'Nie udało się przekazać terminu: ' + error.message : 'Nie udało się przekazać terminu.')
    } finally { setBusy(false) }
  }
  return (
    <section className="day-reminder" aria-label="Eksport do kalendarza">
      <strong><CalendarDays size={17} /> Eksport do kalendarza</strong>
      <p>Własny plan, nie potwierdzenie terminu przez grupę. Eksport nie zawiera nazw ani notatek innych osób.</p>
      <label className="mobile-haptics"><input type="checkbox" checked={allDay} onChange={event => setAllDay(event.target.checked)} /> Cały dzień</label>
      {!allDay && <div className="day-reminder-actions">
        <label>Godzina <input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
        <label>Czas trwania (min) <input type="number" min={15} max={1440} step={15} value={duration} onChange={event => setDuration(Number(event.target.value))} /></label>
      </div>}
      <button className="secondary-button compact" type="button" disabled={busy} onClick={() => void exportEvent()}>Udostępnij plik ICS</button>
      {message && <p role="status">{message}</p>}
    </section>
  )
}
