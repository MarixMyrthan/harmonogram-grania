import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMonthGrid, toDateKey } from '../src/lib/date.ts'

process.env.TZ = 'Europe/Warsaw'

test('calendar grid starts Monday and contains each day once', () => {
  const grid = buildMonthGrid(new Date(2026, 11, 1))
  assert.equal(grid.length % 7, 0)
  assert.equal(grid[0], null)
  const days = grid.filter(Boolean).map(toDateKey)
  assert.equal(days.length, 31)
  assert.equal(new Set(days).size, 31)
  assert.equal(days[0], '2026-12-01')
  assert.equal(days.at(-1), '2026-12-31')
})

import { findUpcomingDates } from '../src/lib/upcomingDates.ts'
test('common dates require every member and exclude unavailable or past dates', () => {
  const profiles = [{id:'a'}, {id:'b'}]
  const row = (day, user_id, status) => ({day, user_id, status})
  const rows = [
    row('2026-12-12','a','available'), row('2026-12-12','b','available'),
    row('2026-12-13','a','available'),
    row('2026-12-14','a','available'), row('2026-12-14','b','unavailable'),
    row('2026-12-15','a','available'), row('2026-12-15','b','unsure'),
    row('2026-12-16','a','available'), row('2026-12-16','b','available'),
    row('2026-12-16','other','unavailable'),
  ]
  const results = findUpcomingDates(profiles, rows, '2026-12-13')
  assert.deepEqual(results.map(r => [r.day,r.availableCount,r.unsureCount]), [
    ['2026-12-15',1,1], ['2026-12-16',2,0]
  ])
  assert.equal(findUpcomingDates(profiles, rows, '2026-12-13',1).length,1)
  assert.deepEqual(findUpcomingDates([],rows,'2026-12-13'),[])
})

import { failureFromStatus, failureFromNetwork, DISCORD_SUPPORT_URL } from '../src/lib/backendHealth.ts'
test('paused project is distinguished from network failures and ordinary authentication errors', () => {
  assert.equal(failureFromStatus(540), 'paused')
  for (const status of [402,500,502,503,504,544]) assert.equal(failureFromStatus(status), 'unavailable')
  for (const status of [200,400,401,403,429]) assert.equal(failureFromStatus(status), null)
  assert.equal(failureFromNetwork(false), 'offline')
  assert.equal(failureFromNetwork(true), 'unavailable')
  assert.equal(DISCORD_SUPPORT_URL, 'https://discord.com/users/310808683414159360')
})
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
