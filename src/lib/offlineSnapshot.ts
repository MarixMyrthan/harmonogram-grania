import type { AvailabilityStatus } from '../types'

export const SNAPSHOT_TTL = 24 * 60 * 60 * 1000
export interface OwnDay { day: string; status: AvailabilityStatus }
export interface OwnSnapshot { owner: string; savedAt: number; days: OwnDay[] }

export function readSnapshot(raw: string | null, owner: string, now = Date.now()): OwnSnapshot | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as OwnSnapshot
    if (value.owner !== owner || !Number.isFinite(value.savedAt) || value.savedAt > now ||
        now - value.savedAt >= SNAPSHOT_TTL || !Array.isArray(value.days) || value.days.length > 100) return null
    if (!value.days.every(row => typeof row.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.day) &&
      ['available', 'unsure', 'unavailable'].includes(row.status))) return null
    return value
  } catch { return null }
}
