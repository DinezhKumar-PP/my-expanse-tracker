import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { daysOf, firstShown, fullNameOf, nameOf, nearestDay, periodBefore, timeOf } from './period.js'

const december = { year: 2026, month: 12 }
const year = { year: 2026, month: null }

/** Runs a check as if it was noon on that day. */
function on(date, check) {
  const [y, m, d] = date.split('-').map(Number)
  mock.timers.enable({ apis: ['Date'], now: new Date(y, m - 1, d, 12) })
  try {
    check()
  } finally {
    mock.timers.reset()
  }
}

test('a month or a year is over, going on, or still ahead', () => {
  on('2026-12-26', () => {
    const times = (periods) => periods.map(timeOf)
    assert.deepEqual(times([december, year, { year: 2026 }]), ['now', 'now', 'now'])
    assert.deepEqual(times([{ year: 2026, month: 11 }, { year: 2025, month: 12 }, { year: 2025, month: null }]), ['past', 'past', 'past'])
    assert.deepEqual(times([{ year: 2027, month: 1 }, { year: 2027, month: null }]), ['ahead', 'ahead'])
  })
  on('2026-09-30', () => assert.deepEqual([9, 10, 8].map((month) => timeOf({ year: 2026, month })), ['now', 'ahead', 'past']))
})

test('a month is named with its year only when that is not this one', () => {
  on('2026-12-26', () => {
    assert.deepEqual([december, year, { year: 2025, month: 3 }].map(nameOf), ['December', '2026', 'March'])
    assert.deepEqual([december, year, { year: 2025, month: 3 }, { year: 2025 }].map(fullNameOf), ['December', '2026', 'March 2025', '2025'])
  })
})

test('before January comes the December of another year', () => {
  assert.deepEqual([december, { year: 2026, month: 1 }, year].map(periodBefore), [{ year: 2026, month: 11 }, { year: 2025, month: 12 }, { year: 2025 }])
})

test('the days that have begun are counted, today included', () => {
  on('2024-02-10', () => {
    assert.deepEqual(daysOf({ year: 2024, month: 2 }), { all: 29, begun: 10 })
    assert.deepEqual(daysOf({ year: 2024 }), { all: 366, begun: 41 })
    assert.deepEqual([daysOf({ year: 2024, month: 1 }), daysOf({ year: 2024, month: 3 })], [{ all: 31, begun: 31 }, { all: 31, begun: 0 }])
    assert.deepEqual([daysOf({ year: 2023 }), daysOf({ year: 2025 })], [{ all: 365, begun: 365 }, { all: 365, begun: 0 }])
  })
})

test('this year opens with the current month, and other years open as a whole', () => {
  on('2026-12-26', () => assert.deepEqual([2026, 2025, 2027].map(firstShown), [12, null, null]))
  on('2027-01-01', () => assert.deepEqual([2026, 2027].map(firstShown), [null, 1]))
})

test('a new entry is dated today, or the nearest day to it in the month on screen', () => {
  on('2026-12-26', () => {
    assert.deepEqual([december, year].map(nearestDay), ['2026-12-26', '2026-12-26'])
    assert.deepEqual([{ year: 2026, month: 2 }, { year: 2024, month: 2 }, { year: 2025, month: null }].map(nearestDay), ['2026-02-28', '2024-02-29', '2025-12-31'])
    assert.deepEqual([{ year: 2027, month: 1 }, { year: 2027, month: null }].map(nearestDay), ['2027-01-01', '2027-01-01'])
  })
})
