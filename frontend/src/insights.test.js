import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateOfDay, dayOfYear, daysIn, weekday } from './format.js'
import {
  brightness, categoryYear, climbOf, dayFlows, glassOf, investedPart, keptShare, keptSoFar, monthFlows,
  nextRoundSum, pastYears, resultOf, sumOf, sunHeight, yearFlow,
} from './insights.js'

const income = (date, amount) => ({ type: 'income', category: 'INCOME', description: 'Salary', date, amount })
const expense = (date, amount, description = 'Rent', category = 'HOUSING') => ({ type: 'expense', category, description, date, amount })
const investment = (date, amount) => ({ type: 'investment', category: 'SAVINGS', description: 'Index fund SIP', date, amount })
const withdrawal = (date, amount) => ({ type: 'withdrawal', category: 'SAVINGS', description: 'Sold units', date, amount })

test('days of the year are counted from 1, with a 29 February in leap years', () => {
  assert.deepEqual(['2026-01-01', '2026-12-25', '2026-12-31', '2024-12-31'].map(dayOfYear), [1, 359, 365, 366])
  assert.deepEqual([daysIn(2024), daysIn(2025), daysIn(1900)], [366, 365, 365])
  assert.deepEqual([dateOfDay(2026, 359), dateOfDay(2024, 60)], ['2026-12-25', '2024-02-29'])
  assert.equal(weekday('2026-12-25'), 'Friday')
})

test('money is added up by year, month and day', () => {
  const entries = [income('2026-01-01', 1000.1), expense('2026-01-01', 0.2), expense('2026-12-31', 300.3)]
  assert.deepEqual(yearFlow(entries), { cameIn: 1000.1, spent: 300.5, invested: 0, kept: 699.6, count: 3 })

  const months = monthFlows(entries)
  assert.deepEqual([months.length, months[0].kept, months[5].count, months[11].kept], [12, 999.9, 0, -300.3])

  const days = dayFlows(entries, 2026)
  assert.deepEqual([days.length, days[0].count, days[364].spent], [365, 2, 300.3])
})

test('invested money is kept, not spent', () => {
  const entries = [income('2026-01-01', 1000), expense('2026-01-02', 600), investment('2026-01-07', 150.5), withdrawal('2026-02-01', 50.25)]
  const year = yearFlow(entries)
  assert.deepEqual(year, { cameIn: 1000, spent: 600, invested: 100.25, kept: 400, count: 4 })
  assert.deepEqual([keptShare(year), investedPart(year)], [0.4, 0.250625])

  const [january, february] = monthFlows(entries)
  assert.deepEqual([january.invested, february.invested, february.kept], [150.5, -50.25, 0])
  assert.equal(glassOf(monthFlows(entries), 1).share, 0.6)
})

test('past years come latest first, and this year and later ones are not among them', () => {
  const year = (number, income, total, invested) => ({ year: number, income, total, invested, months: [total] })
  const years = pastYears([year(2024, 1000.1, 300.3, 0), year(2025, 0, 50, 20), year(2026, 9, 9, 9), year(2027, 9, 9, 9)], 2026)
  assert.deepEqual(years, [
    { year: 2025, months: [50], flow: { cameIn: 0, spent: 50, invested: 20, kept: -50 } },
    { year: 2024, months: [300.3], flow: { cameIn: 1000.1, spent: 300.3, invested: 0, kept: 699.8 } },
  ])
  assert.deepEqual(years.map(({ flow }) => resultOf(flow)), [{ amount: 50, words: 'spent' }, { amount: 699.8, words: 'kept' }])
  assert.deepEqual(resultOf({ cameIn: 10, spent: 15, kept: -5 }), { amount: 5, words: 'over' })
  assert.deepEqual(pastYears([], 2026), [])
})

test('the ring turns green only as far as what was kept', () => {
  const parts = [[400, 100], [400, 900], [400, -50], [0, 100], [-20, 100]].map(([kept, invested]) => investedPart({ kept, invested }))
  assert.deepEqual(parts, [0.25, 1, 0, 0, 0])
})

test('moving money between cash and investments changes nothing about what was kept so far', () => {
  const entries = [expense('2026-01-02', 300.1), income('2026-02-01', 1000), investment('2026-02-07', 5000), withdrawal('2026-03-01', 70)]
  assert.deepEqual(keptSoFar(entries, 500), { opening: 500, balance: 1199.9, lowest: 199.9 })
  assert.deepEqual(keptSoFar([], -10.25), { opening: -10.25, balance: -10.25, lowest: -10.25 })
})

test('the sun rises with the share that was kept', () => {
  const kept = (cameIn, spent) => ({ cameIn, spent, kept: cameIn - spent })
  assert.equal(keptShare(kept(100, 69)), 0.31)
  assert.equal(keptShare(kept(100, 150)), -0.5)
  assert.equal(keptShare(kept(0, 150)), null)
  assert.deepEqual([kept(0, 0), kept(0, 9), kept(100, 100), kept(100, 200)].map(sunHeight), [0, 0, 0, 0])
  assert.equal(brightness(kept(100, 70)), 0.5)
  assert.deepEqual([kept(100, 40), kept(100, 0)].map(sunHeight), [1, 1])
  assert.ok(sunHeight(kept(100, 80)) < sunHeight(kept(100, 70)))
})

test("a month's glass holds its income or, without any, a usual month's spending", () => {
  const months = monthFlows([income('2026-01-01', 200), expense('2026-01-02', 50)])
  assert.deepEqual(glassOf(months, 1), { holds: 200, of: 'income', share: 0.25, fromBefore: 0, over: 0 })
  assert.deepEqual(glassOf(monthFlows([]), 3), { holds: 0, of: 'usual', share: 0, fromBefore: 0, over: 0 })

  const withoutIncome = monthFlows([expense('2026-01-02', 50), expense('2026-02-02', 150)])
  assert.deepEqual(glassOf(withoutIncome, 2), { holds: 100, of: 'usual', share: 1.5, fromBefore: 0, over: 0 })
  assert.deepEqual(glassOf(withoutIncome, 3), { holds: 100, of: 'usual', share: 0, fromBefore: 0, over: 0 })
})

test('what a month leaves over is carried into the next one, across years too', () => {
  const months = monthFlows([
    income('2026-01-01', 1000), expense('2026-01-02', 600.1), investment('2026-01-07', 100),
    expense('2026-03-02', 450), withdrawal('2026-04-01', 60.05),
  ], 200.2)
  assert.deepEqual(months.slice(0, 5).map(({ before, after }) => [before, after]),
    [[200.2, 500.1], [500.1, 500.1], [500.1, 50.1], [50.1, 110.15], [110.15, 110.15]])
  assert.deepEqual([months[0].cameIn, months[1].cameIn, months[2].kept], [1000, 0, -450]) // carried money is no income
  assert.deepEqual(monthFlows([expense('2026-01-02', 5)], -10)[1].before, -15) // and a shortage is carried as well
})

test('money from earlier months pays for what the income of a month does not cover', () => {
  const december = (cameIn, spent, before) => glassOf(monthFlows([income('2026-01-01', cameIn), expense('2026-01-02', spent)], before), 1)
  assert.deepEqual(december(540, 586.95, 3000), { holds: 540, of: 'income', share: 1, fromBefore: 46.95, over: 0 })
  assert.deepEqual(december(540, 640.5, 100.5), { holds: 540, of: 'income', share: 1, fromBefore: 100.5, over: 0 })
  assert.deepEqual(december(100, 300, 50), { holds: 100, of: 'income', share: 2, fromBefore: 50, over: 150 })
  assert.deepEqual(december(100, 300, -50), { holds: 100, of: 'income', share: 3, fromBefore: 0, over: 200 })
  assert.deepEqual(december(0, 25, 100), { holds: 100, of: 'leftOver', share: 0.25, fromBefore: 0, over: 0 })
  assert.deepEqual(december(0, 150, 100), { holds: 100, of: 'leftOver', share: 1.5, fromBefore: 0, over: 50 })
})

test('the climb goes to the next round sum', () => {
  assert.deepEqual(
    [468243.4, 106270, 95000, 100000, 500000, 999, 1000, 0, -5].map(nextRoundSum),
    [500000, 150000, 100000, 150000, 600000, 1000, 1500, 1000, 0],
  )
  const rising = climbOf({ opening: 200000, balance: 275000, lowest: 190000, finished: false })
  assert.deepEqual(rising, { from: 200000, to: 300000, progress: 0.75, slipped: false, left: 25000 })
})

test('a balance that slipped climbs back to where the year began', () => {
  const back = climbOf({ opening: 1000, balance: 700, lowest: 200, finished: false })
  assert.deepEqual(back, { from: 200, to: 1000, progress: 0.625, slipped: true, left: 300 })
  assert.equal(climbOf({ opening: 1000, balance: 700, lowest: 700, finished: false }).progress, 0)
  assert.equal(climbOf({ opening: -500, balance: -100, lowest: -500, finished: false }).to, 0)
  assert.deepEqual(climbOf({ opening: 1000, balance: 700, lowest: 200, finished: true }).progress, 0)
  assert.deepEqual(climbOf({ opening: 1000, balance: 7000, lowest: 200, finished: true }).progress, 1)
})

test('a category knows its months and its largest expense', () => {
  const entries = [expense('2026-01-01', 90), expense('2026-01-09', 10.5), expense('2026-03-01', 200), expense('2026-03-02', 999, 'Bus', 'TRANSPORT')]
  const housing = categoryYear(entries, 'HOUSING')
  assert.deepEqual([housing.months.slice(0, 3), housing.largest.amount, housing.count], [[100.5, 0, 200], 200, 3])
  assert.deepEqual([categoryYear([], 'HOUSING').largest, categoryYear([], 'HOUSING').count], [null, 0])

  const savings = categoryYear([...entries, investment('2026-01-07', 400), investment('2026-02-07', 450), withdrawal('2026-02-08', 900.5)], 'SAVINGS')
  assert.deepEqual([savings.months.slice(0, 3), savings.largest.amount, savings.count, savings.takenOut], [[400, 450, 0], 450, 2, 900.5])
  assert.equal(housing.takenOut, 0)
})

test('amounts add up to the paisa', () => {
  assert.equal(sumOf([0.1, 0.2]), 0.3)
  assert.equal(sumOf([150000, 75000.5, 40000.25]), 265000.75)
  assert.equal(sumOf([]), 0)
})
