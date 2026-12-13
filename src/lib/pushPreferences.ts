export type PushPreferences = { chat: boolean; jackpot: boolean; ideas: boolean }
export type PushRegistration = {
  owner: string
  installationId: string
  preferences: PushPreferences
  confirmedAt: number
}
export const emptyPushPreferences = (): PushPreferences => ({ chat: false, jackpot: false, ideas: false })
export const wantsPush = (prefs: PushPreferences) => prefs.chat || prefs.jackpot || prefs.ideas
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function readPushRegistration(raw: string | null): PushRegistration | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as PushRegistration
    if (!uuid.test(value.owner) || !uuid.test(value.installationId) ||
        typeof value.confirmedAt !== 'number' || !Number.isFinite(value.confirmedAt) ||
        value.confirmedAt < 0 || !value.preferences ||
        typeof value.preferences.chat !== 'boolean' || typeof value.preferences.jackpot !== 'boolean' ||
        typeof value.preferences.ideas !== 'boolean') return null
    return {
      owner: value.owner, installationId: value.installationId, confirmedAt: value.confirmedAt,
      preferences: { chat: value.preferences.chat, jackpot: value.preferences.jackpot, ideas: value.preferences.ideas },
    }
  } catch { return null }
}
