import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  arrivalInWords, earlyInWords, monthAfter, paceOf, pastTargetsOf, percentOf, progressOf, putIn, storiesOf, timeLeft, waysUntil, worthIn,
} from './targets.js'

/** What is usual in a month: this much is invested, and this much is kept. */
const usually = (invested, kept = 0, soFar = 0) => ({ invested: { usual: invested, months: 12 }, kept: { usual: kept, months: 12 }, soFar })
const december = { year: 2026, month: 12, day: 26 }
const march = { year: 2026, month: 3, day: 10 }

/** As the backend tells it: the totals, and of how many full months. */
const pace = ([invested, investedIn], [kept, keptIn], soFar = 0) =>
  ({ invested: { total: invested, months: investedIn }, kept: { total: kept, months: keptIn }, soFar })

test('the average month is the total by the number of months, or the current one as long as there is no other', () => {
  assert.deepEqual(paceOf({ ledger: pace([2400, 12], [750, 3], 50.5), added: [] }),
    { invested: { usual: 200, months: 12 }, kept: { usual: 250, months: 3 }, soFar: 50.5 })
  assert.deepEqual(paceOf({ ledger: pace([90, 0], [400.5, 0], 90), added: [] }),
    { invested: { usual: 90, months: 0 }, kept: { usual: 400.5, months: 0 }, soFar: 90 })
})

test('what people added to a joint profile comes on top of its own ledger', () => {
  const added = [{ username: 'asha', pace: pace([300, 1], [6000, 12], 100) }, { username: 'ravi', pace: pace([20, 0], [90, 0], 20) }]
  assert.deepEqual(paceOf({ ledger: pace([0, 0], [-400, 2]), added }),
    { invested: { usual: 320, months: 1 }, kept: { usual: 390, months: 12 }, soFar: 120 })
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
  const { ways, ...thisYear } = progressOf({ year: 2026, amount: 400000 }, 336200, usually(4000, 20000, 4000), december)
  assert.deepEqual(thisYear, { share: 0.8405, toGo: 63800, months: 1, perMonth: 63800, expected: 336200, verdict: 'Behind' })
  assert.deepEqual(ways, [
    { kind: 'invested', usual: 4000, expected: 336200, after: 16, early: -16 },
    { kind: 'kept', usual: 20000, expected: 352200, after: 3, early: -3 }, // 16,000 more this month, and then three times 20,000
  ])

  const later = progressOf({ year: 2030, amount: 1000000 }, 336200, usually(4000, 0, 4000), december)
  assert.deepEqual([later.toGo, later.months, later.expected], [663800, 49, 528200])
  assert.equal(Math.ceil(later.perMonth), 13547)
})

test('what it is likely to be at the end of a year is known without a target, too', () => {
  const expected = (year, worth, pace) => waysUntil(year, worth, pace, december).map((way) => way.expected)
  assert.deepEqual(expected(2026, 1000, usually(100, 250, 40)), [1060, 1210])
  assert.deepEqual(expected(2030, 1000, usually(100, 250, 40)), [5860, 13210]) // 48 more months
  assert.deepEqual(expected(2030, 1000, usually(0, -84000)), [1000, 1000])
  assert.deepEqual(expected(2027, -300, usually(-50, 10)), [0, 130]) // more was taken out than put in
})

test('it is reached with what still comes this month, and then with what is usual', () => {
  const arrival = (amount, year = 2027) => {
    const [{ after, early }] = progressOf({ year, amount }, 1000, usually(100, 0, 40), march).ways
    const { month, ...when } = monthAfter(march, after)
    return [when.year, month, early]
  }
  assert.deepEqual(arrival(1060), [2026, 3, 21])
  assert.deepEqual(arrival(1061), [2026, 4, 20])
  assert.deepEqual(arrival(1960), [2026, 12, 12])
  assert.deepEqual(arrival(1960.01), [2027, 1, 11])
  assert.deepEqual(arrival(1960, 2026), [2026, 12, 0])
  assert.deepEqual(arrival(1960.01, 2026), [2027, 1, -1])
})

test('a third of a rupee more or less does not move it by a month', () => {
  // 59,500 in 12 months are 4,958.33 in one, and 48 of these are exactly what is still to go
  const target = { year: 2030, amount: 400000 }
  const { ways, verdict } = progressOf(target, 162000, paceOf({ ledger: pace([59500, 12], [0, 0], 5000), added: [] }), december)
  assert.deepEqual([ways[0].after, ways[0].early, verdict], [48, 0, 'On track'])
})

test('if nothing is left over in a month, or more is taken out than put in, it leads nowhere', () => {
  for (const usual of [0, -50]) {
    const { expected, toGo, verdict, ways } = progressOf({ year: 2030, amount: 1000 }, 200, usually(usual, usual), march)
    assert.deepEqual([expected, toGo, verdict], [200, 800, 'Behind'])
    assert.deepEqual(ways.map(({ after, early }) => [after, early]), [[null, null], [null, null]])
  }
  assert.equal(progressOf({ year: 2026, amount: 1000 }, -300, usually(0), december).toGo, 1000)
})

test('what is more than fifty years away has no date', () => {
  const after = (amount) => progressOf({ year: 2030, amount }, 0, usually(10, 0, 10), march).ways[0].after
  assert.deepEqual([after(6000), after(6000.01)], [600, null])
})

test('a target that was passed has nothing to go', () => {
  const { share, toGo, perMonth, verdict } = progressOf({ year: 2026, amount: 1000 }, 1500, usually(10), march)
  assert.deepEqual([share, toGo, perMonth, verdict], [1.5, 0, 0, 'Ahead'])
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

test('how much earlier or later it is than the end of the year is told in years and months', () => {
  assert.deepEqual([0, 1, 30, -4, -12].map(earlyInWords),
    ['just in time', '1 month early', '2 years 6 months early', '4 months late', '1 year late'])
})

test('the month of arrival names its year only when that is a later one', () => {
  assert.deepEqual(
    [{ year: 2026, month: 3 }, { year: 2026, month: 8 }, { year: 2029, month: 8 }].map((when) => arrivalInWords(when, march)),
    ['this month', 'in August', 'in August 2029'],
  )
})

test('the verdict says where it leads until the end of the year if as much is invested as usual', () => {
  const verdict = (amount, { worth = 1000, year = 2026 } = {}) =>
    progressOf({ year, amount }, worth, usually(100, 5000, 100), march).verdict // 9 more months lead to 1900
  assert.deepEqual([2500, 1900.01, 1900, 1800, 1728].map((amount) => verdict(amount)), ['Behind', 'Behind', 'On track', 'On track', 'On track'])
  assert.deepEqual([1900 / 1.1, 1500, 1000, 10].map((amount) => verdict(amount)), ['Ahead', 'Ahead', 'Ahead', 'Ahead'])
  assert.equal(verdict(2500, { year: 2027 }), 'Ahead') // with a year more
  assert.equal(verdict(1500, { year: 2025 }), 'Behind') // that year is over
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
