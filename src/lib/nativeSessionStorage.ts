import { SecureStorage, KeychainAccess } from '@aparajita/capacitor-secure-storage'

const PREFIX = 'harmonogram-auth-v1-'
const MARKER = 'harmonogram:secure-session-initialized'
let initialization: Promise<void> | undefined

function initialize() {
  if (!initialization) {
    initialization = (async () => {
      await SecureStorage.setKeyPrefix(PREFIX)
      await SecureStorage.setSynchronize(false)
      await SecureStorage.setDefaultKeychainAccess(KeychainAccess.whenUnlockedThisDeviceOnly)
      // Keychain entries may survive iOS uninstall. A fresh WebView installation
      // must not automatically restore a previous installation's login.
      if (localStorage.getItem(MARKER) !== '1') {
        await SecureStorage.clear(false)
        localStorage.setItem(MARKER, '1')
      }
    })().catch(error => {
      initialization = undefined
      throw error
    })
  }
  return initialization
}

// Only selected for native builds. Never fall back to plaintext on native errors.
export const nativeSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    await initialize()
    const value = await SecureStorage.getItem(key)
    const legacy = localStorage.getItem(key)
    if (value !== null) {
      localStorage.removeItem(key)
      return value
    }
    if (legacy !== null) {
      await SecureStorage.setItem(key, legacy)
      localStorage.removeItem(key)
    }
    return legacy
  },
  async setItem(key: string, value: string): Promise<void> {
    await initialize()
    await SecureStorage.setItem(key, value)
    localStorage.removeItem(key)
  },
  async removeItem(key: string): Promise<void> {
    await initialize()
    localStorage.removeItem(key)
    await SecureStorage.removeItem(key)
  },
}
