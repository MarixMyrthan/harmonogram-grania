import { useEffect, useRef } from 'react'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'

export const NATIVE_RESUME_EVENT = 'harmonogram:native-resume'

// A single listener per mounted root. React StrictMode may dispose before
// native listener registration resolves, so remove late handles as well.
export function useNativeLifecycle(onBack: () => boolean) {
  const backRef = useRef(onBack)
  useEffect(() => { backRef.current = onBack }, [onBack])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let disposed = false
    const handles: PluginListenerHandle[] = []
    const retain = (promise: Promise<PluginListenerHandle>) => {
      void promise.then(handle => {
        if (disposed) return handle.remove()
        handles.push(handle)
      }).catch(error => console.warn('Native listener unavailable', error))
    }

    let wasInactive = false
    let lastRefresh = 0
    const refresh = () => {
      if (disposed || Date.now() - lastRefresh < 1500) return
      lastRefresh = Date.now()
      window.dispatchEvent(new Event(NATIVE_RESUME_EVENT))
    }
    retain(NativeApp.addListener('appStateChange', ({ isActive }) => {
      if (disposed) return
      if (!isActive) { wasInactive = true; return }
      if (wasInactive) { wasInactive = false; refresh() }
    }))
    const reconnect = () => { lastRefresh = 0; refresh() }
    window.addEventListener('online', reconnect)

    if (Capacitor.getPlatform() === 'android') {
      retain(NativeApp.addListener('backButton', () => {
        if (disposed) return
        if (!backRef.current()) {
          void NativeApp.minimizeApp().catch(error => console.warn('Cannot minimize app', error))
        }
      }))
    }
    return () => {
      disposed = true
      window.removeEventListener('online', reconnect)
      for (const handle of handles) void handle.remove().catch(console.warn)
    }
  }, [])
}
