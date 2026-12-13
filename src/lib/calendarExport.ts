import { fromDateKey, toDateKey } from './date.ts'

const title = 'Harmonogram grania'
const appDomain = 'pl.marixmyrthan.harmonogramgrania'

function compactDate(day: string) { return day.replaceAll('-', '') }

export function calendarFile(day: string, startTime: string, duration: number, allDay: boolean, now = new Date()) {
  const start = fromDateKey(day)
  if (Number.isNaN(start.getTime()) || toDateKey(start) !== day) throw new Error('Nieprawidłowa data.')
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const utc = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const end = new Date(start)
  let dates: string[]
  if (allDay) {
    end.setDate(end.getDate() + 1)
    dates = ['DTSTART;VALUE=DATE:' + compactDate(day), 'DTEND;VALUE=DATE:' + compactDate(toDateKey(end))]
  } else {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !Number.isInteger(duration) || duration < 15 || duration > 1440) {
      throw new Error('Wybierz prawidłową godzinę i czas trwania.')
    }
    const [hour, minute] = startTime.split(':').map(Number)
    start.setHours(hour, minute, 0, 0)
    if (start.getHours() !== hour || start.getMinutes() !== minute) throw new Error('Ta godzina nie istnieje w lokalnej strefie czasowej.')
    end.setTime(start.getTime() + duration * 60000)
    dates = ['DTSTART:' + utc(start), 'DTEND:' + utc(end)]
  }
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + appDomain + '//PL', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + day + '@' + appDomain, 'DTSTAMP:' + stamp, ...dates,
    'SUMMARY:' + title, 'STATUS:TENTATIVE', 'TRANSP:OPAQUE',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
