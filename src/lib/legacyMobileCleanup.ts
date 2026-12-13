import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { nativeSessionStorage } from './nativeSessionStorage'

// Compatibility cleanup for upgrades from the retired features.
// No new reminders are scheduled, no permission is requested, and no
// authentication/session key is deleted. Run even when the UI is locked.
export async function cleanRetiredMobileFeatures() {
  if (!Capacitor.isNativePlatform()) return
  localStorage.removeItem('harmonogram:push-registration-v1')
  await Promise.allSettled([
    nativeSessionStorage.removeItem('own-availability-snapshot'),
    (async () => {
      const { notifications } = await LocalNotifications.getPending()
      if (notifications.length) await LocalNotifications.cancel({ notifications })
      await LocalNotifications.removeAllDeliveredNotifications()
      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.deleteChannel({ id: 'day-reminders' })
      }
    })(),
  ])
}
