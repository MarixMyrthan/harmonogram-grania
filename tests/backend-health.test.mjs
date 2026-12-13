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
