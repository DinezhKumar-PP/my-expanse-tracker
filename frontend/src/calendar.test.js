import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays, addMonths, dayOfWeek, weeksOf } from './calendar.js'

test('days are added across months, years and leap days', () => {
  assert.equal(addDays('2026-12-25', 1), '2026-12-26')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2027-01-01', -1), '2026-12-31')
  assert.equal(addDays('2024-02-28', 1), '2024-02-29')
  assert.equal(addDays('2026-02-28', 1), '2026-03-01')
})

test('a month that is too short gives its last day', () => {
  assert.equal(addMonths('2026-12-25', 1), '2027-01-25')
  assert.equal(addMonths('2026-03-31', -1), '2026-02-28')
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29')
  assert.equal(addMonths('2024-02-29', 12), '2025-02-28')
  assert.equal(addMonths('2026-01-15', -13), '2024-12-15')
})

test('a month is shown in whole weeks, Sunday first', () => {
  const december = weeksOf('2026-12-25')
  assert.equal(december.length, 5)
  assert.equal(december[0][0], '2026-11-29')
  assert.equal(december.at(-1).at(-1), '2027-01-02')
  assert.ok(december.every((week) => week.length === 7 && dayOfWeek(week[0]) === 0))

  assert.equal(weeksOf('2026-02-10').length, 4) // 28 days that start on a Sunday
  assert.equal(weeksOf('2026-08-10').length, 6) // 31 days that start on a Saturday
})

test('every day of a month is in its weeks exactly once', () => {
  for (let month = '2023-01-01'; month < '2029-01-01'; month = addMonths(month, 1)) {
    const own = weeksOf(month).flat().filter((date) => date.startsWith(month.slice(0, 7)))
    assert.equal(own[0], month)
    assert.equal(addDays(own.at(-1), 1), addMonths(month, 1))
    assert.equal(new Set(own).size, own.length)
  }
})
