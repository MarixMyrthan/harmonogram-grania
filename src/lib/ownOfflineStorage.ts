import { Capacitor } from '@capacitor/core'
import { nativeSessionStorage } from './nativeSessionStorage'
import { readSnapshot, type OwnSnapshot } from './offlineSnapshot'

const KEY = 'own-availability-snapshot'
export async function readOwnOffline(owner: string) {
  if (!Capacitor.isNativePlatform()) return null
  return readSnapshot(await nativeSessionStorage.getItem(KEY), owner)
}
export async function saveOwnOffline(value: OwnSnapshot) {
  if (!Capacitor.isNativePlatform()) return
  await nativeSessionStorage.setItem(KEY, JSON.stringify(value))
}
export async function clearOwnOffline() {
  if (Capacitor.isNativePlatform()) await nativeSessionStorage.removeItem(KEY)
}
