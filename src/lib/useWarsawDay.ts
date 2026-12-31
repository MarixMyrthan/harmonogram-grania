import { NATIVE_RESUME_EVENT } from './nativeLifecycle'
import { useEffect, useState } from 'react'
import { warsawNow } from './date'

export function useWarsawDay() {
  const [today, setToday] = useState(() => warsawNow().day)

  // Local clock only. Recheck hourly for clock changes and on returning to the app.
  useEffect(() => {
    let timer: number
    const refresh = () => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'hidden') return
      const now = new Date()
      const current = warsawNow(now)
      setToday(current.day)
      const remaining = (1440 - current.minute) * 60000 - now.getSeconds() * 1000 - now.getMilliseconds()
      timer = window.setTimeout(refresh, Math.min(3600000, remaining + 50))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener(NATIVE_RESUME_EVENT, refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(NATIVE_RESUME_EVENT, refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  return today
}
