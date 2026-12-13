import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

export function useNativeOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const refresh = () => setOnline(navigator.onLine)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [])
  return !Capacitor.isNativePlatform() || online
}
