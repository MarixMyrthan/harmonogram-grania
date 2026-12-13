import { Capacitor } from '@capacitor/core'
import { Haptics, NotificationType } from '@capacitor/haptics'

const KEY = 'harmonogram:mobile-haptics'
export function hapticsEnabled() {
  try { return localStorage.getItem(KEY) !== 'off' } catch { return true }
}
export function setHapticsEnabled(value: boolean) {
  try { localStorage.setItem(KEY, value ? 'on' : 'off') } catch { /* unavailable */ }
}
export function successHaptic() {
  if (!Capacitor.isNativePlatform() || !hapticsEnabled()) return
  void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
}
