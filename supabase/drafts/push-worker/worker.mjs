import { sendAndroidPush } from './transport.mjs'

// Explicit one-shot runner for trusted server code. Caller supplies a service-role
// Supabase client and short-lived Google OAuth token. No public HTTP endpoint.
export async function runAndroidPushBatch(admin, options, fetcher = fetch) {
  const { data: claims, error } = await admin.rpc('claim_android_push', { p_limit: 10 })
  if (error || !Array.isArray(claims)) throw new Error('Cannot claim push deliveries')
  const totals = { sent: 0, retry: 0, failed: 0, cancelled: 0, unregistered: 0 }
  for (const claim of claims) {
    const { data: rows, error: currentError } = await admin.rpc('current_android_push', {
      p_delivery: claim.delivery_id, p_claim: claim.claim_id,
    })
    if (currentError) throw new Error('Cannot verify current recipient')
    const row = rows?.[0]
    const outcome = row ? await sendAndroidPush(options, {
      token: row.token, category: row.category, eventId: row.event_id, expiresAt: row.expires_at,
    }, claim.attempt, fetcher) : { result: 'cancelled' }
    const { error: finishError } = await admin.rpc('finish_android_push', {
      p_delivery: claim.delivery_id, p_claim: claim.claim_id,
      p_result: outcome.result, p_retry_seconds: outcome.retrySeconds ?? 60,
      p_sent_token: outcome.result === 'unregistered' ? row.token : null,
    })
    if (finishError) throw new Error('Cannot finalize push delivery')
    totals[outcome.result]++
  }
  return totals
}
