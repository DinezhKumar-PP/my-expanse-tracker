import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shortMoney, timeOrDay } from './format.js'

test('short amounts keep their sign', () => {
  assert.equal(shortMoney(274000), '₹2.74L')
  assert.equal(shortMoney(0), '₹0')
  assert.equal(shortMoney(-45000), '-₹45K')
})

test('something of today has a time, anything older a day', () => {
  const now = new Date()
  const justAfterMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5)
  const justBefore = new Date(justAfterMidnight.getTime() - 10 * 60 * 1000)
  assert.match(timeOrDay(justAfterMidnight.toISOString()), /^12:05\sam$/)
  assert.match(timeOrDay(justBefore.toISOString()), /^\d{1,2} \p{L}+$/u)
})
