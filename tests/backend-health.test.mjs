import { test } from 'node:test'
import assert from 'node:assert/strict'
import { failureFromStatus, failureFromNetwork, DISCORD_SUPPORT_URL } from '../src/lib/backendHealth.ts'
test('paused project is distinguished from network failures and ordinary authentication errors', () => {
  assert.equal(failureFromStatus(540), 'paused')
  for (const status of [402,500,502,503,504,544]) assert.equal(failureFromStatus(status), 'unavailable')
  for (const status of [200,400,401,403,429]) assert.equal(failureFromStatus(status), null)
  assert.equal(failureFromNetwork(false), 'offline')
  assert.equal(failureFromNetwork(true), 'unavailable')
  assert.equal(DISCORD_SUPPORT_URL, 'https://discord.com/users/310808683414159360')
})

import { findUpcomingDates } from '../src/lib/upcomingDates.ts'
import { activationCodeForAccount } from '../src/lib/auth.ts'
import { warsawNow } from '../src/lib/date.ts'

test('activation banner belongs only to the account that was activated', () => {
  const code = 'ABC-123'
  assert.equal(activationCodeForAccount(code, 'abc-123@players.invalid'), code)
  assert.equal(activationCodeForAccount(code, 'other@players.invalid'), null)
  assert.equal(activationCodeForAccount(code), null)
  assert.equal(activationCodeForAccount(null, 'abc-123@players.invalid'), null)
})

test('the same responses expire at Warsaw midnight in winter and summer', () => {
  const profiles = [{id:'a'}]
  for (const [before, after] of [
    ['2026-12-31T22:59:59Z', '2026-12-31T23:00:00Z'],
    ['2027-07-14T21:59:59Z', '2027-07-14T22:00:00Z'],
  ]) {
    const current = warsawNow(new Date(before))
    const next = warsawNow(new Date(after))
    assert.equal(current.minute, 1439)
    assert.equal(next.minute, 0)
    const rows = [{day: current.day, user_id: 'a', status: 'available'}]
    assert.equal(findUpcomingDates(profiles, rows, current.day).length, 1)
    assert.equal(findUpcomingDates(profiles, rows, next.day).length, 0)
  }
})
