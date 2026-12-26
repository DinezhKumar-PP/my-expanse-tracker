import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivalInWords, paceOf, pastTargetsOf, percentOf, progressOf, putIn, storiesOf, timeLeft, worthIn } from './targets.js'

const put = (date, amount) => ({ type: 'investment', date, amount })
const took = (date, amount) => ({ type: 'withdrawal', date, amount })
const december = { year: 2026, month: 12, day: 26 }
const march = { year: 2026, month: 3, day: 10 }

test('the usual pace is the average of the last 12 full months', () => {
  const entriesBefore = [put('2025-02-07', 9999), put('2025-03-07', 1200), put('2025-12-07', 600)]
  const entries = [put('2026-02-07', 700), took('2026-02-20', 100), put('2026-03-02', 50), { type: 'expense', date: '2026-02-01', amount: 80 }]
  assert.deepEqual(paceOf({ entriesBefore, entries }, 3), { usual: 200, soFar: 50 })
})

test('months before the first time do not slow the pace down', () => {
  assert.deepEqual(paceOf({ entriesBefore: [], entries: [put('2026-10-07', 300), put('2026-12-07', 90)] }, 12), { usual: 150, soFar: 90 })
  assert.deepEqual(paceOf({ entriesBefore: [], entries: [put('2026-12-07', 90)] }, 12), { usual: 90, soFar: 90 })
  assert.deepEqual(paceOf({ entriesBefore: [], entries: [] }, 1), { usual: 0, soFar: 0 })
})

test('what was put in counts up to this year', () => {
  assert.equal(putIn([{ year: 2025, invested: 100.1 }, { year: 2026, invested: 0.2 }, { year: 2027, invested: 5 }], 2026), 100.3)
})

test('past years are measured by what was entered, or else by the ledger', () => {
  const years = [{ year: 2024, invested: 60 }, { year: 2025, invested: 45.5 }, { year: 2026, invested: 1000 }]
  const pastTargets = [
    { year: 2025, amount: 100, worth: null }, { year: 2024, amount: 80, worth: 64 }, { year: 2023, amount: 50, worth: null },
    { year: 2022, amount: null, worth: 12 },
  ]
  assert.deepEqual(pastTargetsOf({ pastTargets, years }), [
    { year: 2025, amount: 100, worth: 105.5, isFromLedger: true, share: 1.055, verdict: 'Reached' },
    { year: 2024, amount: 80, worth: 64, isFromLedger: false, share: 0.8, verdict: 'Missed' },
    { year: 2023, amount: 50, worth: 0, isFromLedger: true, share: 0, verdict: 'Missed' },
  ])
  assert.deepEqual([2025, 2024, 2023, 2022].map((year) => worthIn(year, { pastTargets, years })), [105.5, 64, null, 12])
  assert.equal(worthIn(2024, { pastTargets: [], years: [{ year: 2024, invested: -5 }] }), null) // more was taken out than put in
})

test('a target is as far away as the months that are left', () => {
  const thisYear = progressOf({ year: 2026, amount: 400000 }, 336200, { usual: 4000, soFar: 4000 }, december)
  assert.deepEqual(thisYear, { share: 0.8405, toGo: 63800, months: 1, perMonth: 63800, expected: 336200, arrival: null, verdict: 'Behind' })

  const later = progressOf({ year: 2030, amount: 1000000 }, 336200, { usual: 4000, soFar: 4000 }, december)
  assert.deepEqual([later.toGo, later.months, later.expected, later.arrival], [663800, 49, 528200, null])
  assert.equal(Math.ceil(later.perMonth), 13547)
})

test('the pace says when a target is reached, with what still comes this month', () => {
  const pace = { usual: 100, soFar: 40 }
  const arrival = (amount, year = 2027) => progressOf({ year, amount }, 1000, pace, march).arrival
  assert.deepEqual(arrival(1060), { year: 2026, month: 3 })
  assert.deepEqual(arrival(1061), { year: 2026, month: 4 })
  assert.deepEqual(arrival(1960), { year: 2026, month: 12 })
  assert.deepEqual(arrival(1960.01), { year: 2027, month: 1 })
  assert.deepEqual(arrival(1960, 2026), { year: 2026, month: 12 }) // just in time
  assert.equal(arrival(1960.01, 2026), null)
  assert.equal(arrival(1000), null) // it is there already
})

test('without a pace, and with more taken out than put in, nothing is expected', () => {
  for (const usual of [0, -50]) {
    const { expected, arrival, toGo, verdict } = progressOf({ year: 2030, amount: 1000 }, 200, { usual, soFar: 0 }, march)
    assert.deepEqual([expected, arrival, toGo, verdict], [200, null, 800, 'Behind'])
  }
  assert.deepEqual(progressOf({ year: 2026, amount: 1000 }, -300, { usual: 0, soFar: 0 }, december).toGo, 1000)
})

test('a target that was passed has nothing to go', () => {
  const { share, toGo, perMonth, arrival } = progressOf({ year: 2026, amount: 1000 }, 1500, { usual: 10, soFar: 0 }, march)
  assert.deepEqual([share, toGo, perMonth, arrival], [1.5, 0, 0, null])
})

test('100% is only there once a target is reached', () => {
  assert.deepEqual([0, 0.84, 0.29, 0.9999, 1, 1.5].map(percentOf), [0, 84, 29, 99, 100, 150])
})

test('the time left is told in days, months or years', () => {
  assert.deepEqual([timeLeft(2026, december, 5), timeLeft(2026, december, 1), timeLeft(2026, december, 0)], ['5 days', '1 day', 'Ends today'])
  assert.deepEqual([2027, 2028, 2030].map((year) => timeLeft(year, december)), ['1 year', '2 years', '4 years'])
  assert.deepEqual([timeLeft(2026, march, 296), timeLeft(2027, march), timeLeft(2026, { ...march, day: 20 }, 286)], ['10 months', '1 year 10 months', '9 months'])
  assert.equal(timeLeft(2027, { year: 2026, month: 11, day: 20 }), '1 year 1 month')
})

test('the month of arrival names its year only when that is a later one', () => {
  assert.deepEqual(
    [{ year: 2026, month: 3 }, { year: 2026, month: 8 }, { year: 2029, month: 8 }].map((when) => arrivalInWords(when, march)),
    ['this month', 'in August', 'in August 2029'],
  )
})

test('the verdict says where the pace leads until the end of the year', () => {
  const verdict = (amount, { worth = 1000, year = 2026, pace = { usual: 100, soFar: 100 } } = {}) =>
    progressOf({ year, amount }, worth, pace, march).verdict // 9 more months: the pace leads to 1900
  assert.deepEqual([2500, 1900.01, 1900, 1800, 1728].map((amount) => verdict(amount)), ['Behind', 'Behind', 'On track', 'On track', 'On track'])
  assert.deepEqual([1900 / 1.1, 1500, 1000, 10].map((amount) => verdict(amount)), ['Ahead', 'Ahead', 'Ahead', 'Ahead'])
  assert.equal(verdict(2500, { year: 2027 }), 'Ahead') // with a year more
  assert.equal(verdict(1500, { year: 2025 }), 'Behind') // that year is over
  const isUnknown = { usual: 0, soFar: 0, isUnknown: true }
  assert.deepEqual([verdict(1001, { pace: isUnknown }), verdict(1000, { pace: isUnknown })], [null, 'Ahead'])
})

test('the history is told target by target', () => {
  let id = 0
  const added = (newYear, newAmount) => ({ id: ++id, status: 'ADDED', oldYear: null, oldAmount: null, newYear, newAmount })
  const changed = (oldYear, oldAmount, newYear, newAmount) => ({ id: ++id, status: 'CHANGED', oldYear, oldAmount, newYear, newAmount })
  const removed = (oldYear, oldAmount) => ({ id: ++id, status: 'REMOVED', oldYear, oldAmount, newYear: null, newAmount: null })
  const history = [
    added(2025, 10), added(2029, 20), // 1, 2
    added(2026, 30), changed(2026, 30, 2026, 40), removed(2026, 40), // 3, 4, 5
    changed(2029, 20, 2030, 25), added(2026, 50), changed(2030, 25, 2030, 60), // 6, 7, 8
  ].reverse()
  const told = storiesOf(history, march).map(({ id, year, counts, isRemoved, lines }) => [id, year, counts, isRemoved, lines.map((line) => line.id)])
  assert.deepEqual(told, [
    [7, 2026, true, false, [7]],
    [2, 2030, true, false, [8, 6, 2]], // the one that moved
    [1, 2025, false, false, [1]], // over
    [3, 2026, false, true, [5, 4, 3]],
  ])
  assert.deepEqual(storiesOf([], march), [])
})
