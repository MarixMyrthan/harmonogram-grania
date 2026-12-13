import { Capacitor } from '@capacitor/core'
import { nativeSessionStorage } from './nativeSessionStorage'
import { readSnapshot, type OwnSnapshot } from './offlineSnapshot'

const KEY = 'own-availability-snapshot'
// Serialize cache operations so an already-started write cannot finish after
// a subsequent sign-out clear. Do not mix this queue with Supabase's auth lock.
let tail: Promise<unknown> = Promise.resolve()
function ordered<T>(work: () => Promise<T>): Promise<T> {
  const operation = tail.then(work)
  tail = operation.catch(() => {})
  return operation
}
export async function readOwnOffline(owner: string) {
  if (!Capacitor.isNativePlatform()) return null
  return ordered(async () => {
    const raw = await nativeSessionStorage.getItem(KEY)
    const snapshot = readSnapshot(raw, owner)
    if (raw !== null && !snapshot) await nativeSessionStorage.removeItem(KEY)
    return snapshot
  })
}
export async function saveOwnOffline(value: OwnSnapshot) {
  if (!Capacitor.isNativePlatform()) return
  await ordered(() => nativeSessionStorage.setItem(KEY, JSON.stringify(value)))
}
export async function clearOwnOffline() {
  if (Capacitor.isNativePlatform()) await ordered(() => nativeSessionStorage.removeItem(KEY))
}
