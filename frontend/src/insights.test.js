import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from './calendar.js'
import { dateOfDay, dayOfYear, daysIn, daysInMonth, thisYear, today, weekday } from './format.js'
import {
  brightness, cashToday, categoryOf, climbOf, dataOf, dayFlows, flowOf, glassOf, investedLately, investedPart, keptShare, keptSoFar,
  monthFlows, monthOfYear, nextRoundSum, pastYears, periodFlow, resultOf, runningTotals, spentBy, sumOf, sunHeight, usualMonth,
} from './insights.js'

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1)
const income = (date, amount) => ({ type: 'income', category: 'INCOME', description: 'Salary', date, amount })
const expense = (date, amount, description = 'Rent', category = 'HOUSING') => ({ type: 'expense', category, description, date, amount })
const investment = (date, amount) => ({ type: 'investment', category: 'SAVINGS', description: 'Index fund SIP', date, amount })
const withdrawal = (date, amount) => ({ type: 'withdrawal', category: 'SAVINGS', description: 'Sold units', date, amount })

test('the cash of today leaves out what is still to come', () => {
  const summary = { year: thisYear(), month: null, openingBalance: 500.5, openingInvested: 0 }
  const entries = [
    income(addDays(today(), -1), 1000), expense(today(), 200.25), investment(today(), 100), expense(addDays(today(), 1), 5000),
  ]
  assert.equal(cashToday({ summary, entries }), 1200.25)
  assert.equal(cashToday({ summary, entries: [] }), 500.5)
})

test('days of the year are counted from 1, with a 29 February in leap years', () => {
  assert.deepEqual(['2026-01-01', '2026-12-25', '2026-12-31', '2024-12-31'].map(dayOfYear), [1, 359, 365, 366])
  assert.deepEqual([daysIn(2024), daysIn(2025), daysIn(1900)], [366, 365, 365])
  assert.deepEqual([daysInMonth(2024, 2), daysInMonth(2026, 2), daysInMonth(2026, 11), daysInMonth(2026, 12)], [29, 28, 30, 31])
  assert.deepEqual([dateOfDay(2026, 359), dateOfDay(2024, 60)], ['2026-12-25', '2024-02-29'])
  assert.equal(weekday('2026-12-25'), 'Friday')
})

test('money is added up by year, month and day', () => {
  const entries = [income('2026-01-01', 1000.1), expense('2026-01-01', 0.2), expense('2026-12-31', 300.3)]
  assert.deepEqual(flowOf(entries), { cameIn: 1000.1, spent: 300.5, invested: 0, kept: 699.6, count: 3 })

  const months = monthFlows(entries)
  assert.deepEqual([months.length, months[0].kept, months[5].count, months[11].kept], [12, 999.9, 0, -300.3])

  const days = dayFlows(entries, { year: 2026 })
  assert.deepEqual([days.length, days[0].count, days[364].spent], [365, 2, 300.3])
  const daysOfDecember = dayFlows(entries.slice(2), { year: 2026, month: 12 })
  assert.deepEqual([daysOfDecember.length, daysOfDecember[0].count, daysOfDecember[30].spent], [31, 0, 300.3])
})

test('invested money is kept, not spent', () => {
  const entries = [income('2026-01-01', 1000), expense('2026-01-02', 600), investment('2026-01-07', 150.5), withdrawal('2026-02-01', 50.25)]
  const year = flowOf(entries)
  assert.deepEqual(year, { cameIn: 1000, spent: 600, invested: 100.25, kept: 400, count: 4 })
  assert.deepEqual([keptShare(year), investedPart(year)], [0.4, 0.250625])

  const [january, february] = monthFlows(entries)
  assert.deepEqual([january.invested, february.invested, february.kept], [150.5, -50.25, 0])
  assert.equal(glassOf(january, 0).share, 0.6)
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
  const [january] = monthFlows([income('2026-01-01', 200), expense('2026-01-02', 50)])
  assert.deepEqual(glassOf(january, 50), { holds: 200, of: 'income', share: 0.25, fromBefore: 0, over: 0 })

  const withoutIncome = monthFlows([expense('2026-01-02', 50), expense('2026-02-02', 150)])
  const usual = usualMonth(withoutIncome)
  assert.deepEqual([usual, usualMonth(monthFlows([]))], [100, 0])
  assert.deepEqual(glassOf(withoutIncome[1], usual), { holds: 100, of: 'usual', share: 1.5, fromBefore: 0, over: 0 })
  assert.deepEqual(glassOf(withoutIncome[2], usual), { holds: 100, of: 'usual', share: 0, fromBefore: 0, over: 0 })
  assert.deepEqual(glassOf(withoutIncome[2], 0), { holds: 0, of: 'usual', share: 0, fromBefore: 0, over: 0 })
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

// Two years as the backend gives them, with 500 in cash and 40 in investments before the second one
const YEARS = {
  summary: { year: 2026, openingBalance: 500, openingInvested: 40 },
  entriesBefore: [
    expense('2025-11-30', 70), investment('2025-11-30', 30), expense('2025-12-10', 25.5), expense('2025-12-20', 100), investment('2025-12-21', 10),
  ],
  entries: [
    income('2026-01-01', 1000), expense('2026-01-05', 300.1), expense('2026-01-15', 50.2, 'Bus', 'TRANSPORT'), investment('2026-01-20', 200),
    expense('2026-02-10', 80), expense('2026-02-11', 90, 'Train', 'TRANSPORT'), expense('2026-02-28', 5), withdrawal('2026-02-28', 60.4),
  ],
}

test('a month looks like a year of its own, which starts with what the months before it left over', () => {
  const january = monthOfYear(YEARS, 1)
  assert.deepEqual(january.summary, {
    year: 2026, month: 1, total: 350.3, invested: 200, count: 2, openingBalance: 500, openingInvested: 40, previousTotal: 125.5,
    categories: [{ category: 'HOUSING', total: 300.1 }, { category: 'TRANSPORT', total: 50.2 }],
  })
  assert.deepEqual(january.entries, YEARS.entries.slice(0, 4))
  assert.deepEqual(periodFlow(january), { cameIn: 1000, spent: 350.3, invested: 200, kept: 649.7, count: 4, before: 500, after: 949.7 })
  const { entries, categories, ...december } = january.previous
  assert.deepEqual(december, { year: 2025, month: 12, total: 125.5, invested: 10, count: 2 })
  assert.deepEqual([entries, categories], [YEARS.entriesBefore.slice(2), [{ category: 'HOUSING', total: 125.5 }]])

  const february = monthOfYear(YEARS, 2)
  assert.deepEqual([february.summary.openingBalance, february.summary.openingInvested, february.summary.invested], [949.7, 240, -60.4])
  assert.deepEqual(february.summary.categories.map(({ category }) => category), ['TRANSPORT', 'HOUSING']) // the largest first
  assert.deepEqual([february.previous.year, february.previous.month, february.summary.previousTotal], [2026, 1, 350.3])
  assert.equal(periodFlow(february).after, 835.1)

  const march = monthOfYear(YEARS, 3)
  assert.deepEqual([march.summary.total, march.summary.count, march.summary.categories, march.entries], [0, 0, [], []])
  assert.deepEqual([periodFlow(march).before, periodFlow(march).after, march.summary.openingInvested], [835.1, 835.1, 179.6])
})

test('the months of a year continue each other, and together they are the year', () => {
  const months = MONTH_NUMBERS.map((month) => monthOfYear(YEARS, month))
  const flowsOfMonths = months.map(periodFlow)
  assert.deepEqual(flowsOfMonths, monthFlows(YEARS.entries, 500))
  const year = periodFlow(YEARS)
  for (const part of ['cameIn', 'spent', 'invested', 'kept', 'count']) assert.equal(sumOf(flowsOfMonths.map((flow) => flow[part])), year[part])
  assert.deepEqual([flowsOfMonths[0].before, flowsOfMonths[11].after], [year.before, year.after])
  assert.deepEqual(months.flatMap(({ entries }) => entries), YEARS.entries)
})

test('a month that still goes on is compared with as many days of the month before', () => {
  assert.deepEqual([4, 5, 14, 15, 31].map((day) => monthOfYear(YEARS, 2, day).summary.previousTotal), [0, 300.1, 300.1, 350.3, 350.3])
  assert.equal(monthOfYear(YEARS, 1, 10).summary.previousTotal, 25.5)
  assert.equal(monthOfYear(YEARS, 1, 10).previous.total, 125.5) // which is the whole month all the same
})

test('money that was put away is known for the latest three months or years', () => {
  const years = [{ year: 2024, invested: 7 }, { year: 2026, invested: 139.6 }]
  const amounts = (period) => investedLately({ ...YEARS, years }, period).map(({ year, month, invested }) => [year, month, invested])
  assert.deepEqual(amounts({ year: 2026, month: 1 }), [[2025, 11, 30], [2025, 12, 10], [2026, 1, 200]])
  assert.deepEqual(amounts({ year: 2026, month: 2 }), [[2025, 12, 10], [2026, 1, 200], [2026, 2, -60.4]])
  assert.deepEqual(amounts({ year: 2026, month: 12 }), [[2026, 10, 0], [2026, 11, 0], [2026, 12, 0]])
  assert.deepEqual(amounts({ year: 2026 }), [[2024, undefined, 7], [2025, undefined, 0], [2026, undefined, 139.6]])
})

test('spending adds up from day to day', () => {
  const totals = runningTotals(monthOfYear(YEARS, 1).entries.filter(({ type }) => type === 'expense'), { year: 2026, month: 1 })
  assert.deepEqual([totals.length, totals[3], totals[4], totals[13], totals[14], totals[30]], [31, 0, 300.1, 300.1, 350.3, 350.3])
  assert.deepEqual(runningTotals([], { year: 2024, month: 2 }), Array(29).fill(0))
})

test('money from earlier months pays for what the income of a month does not cover', () => {
  const december = (cameIn, spent, before) => glassOf({ cameIn, spent, before }, 0)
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
  const housing = categoryOf(entries, 'HOUSING')
  assert.deepEqual([housing.months.slice(0, 3), housing.largest.amount, housing.count], [[100.5, 0, 200], 200, 3])
  assert.deepEqual(housing.entries, entries.slice(0, 3))
  assert.deepEqual([categoryOf([], 'HOUSING').largest, categoryOf([], 'HOUSING').count], [null, 0])

  const savings = categoryOf([...entries, investment('2026-01-07', 400), investment('2026-02-07', 450), withdrawal('2026-02-08', 900.5)], 'SAVINGS')
  assert.deepEqual([savings.months.slice(0, 3), savings.largest.amount, savings.count, savings.takenOut], [[400, 450, 0], 450, 2, 900.5])
  assert.equal(housing.takenOut, 0)
})

test('amounts add up to the paisa', () => {
  assert.equal(sumOf([0.1, 0.2]), 0.3)
  assert.equal(sumOf([150000, 75000.5, 40000.25]), 265000.75)
  assert.equal(sumOf([]), 0)
})

test('the report on one person only counts what is theirs', () => {
  const [asha, ravi] = ['asha', 'ravi'].map((by) => (entry) => ({ ...entry, by }))
  const data = {
    categories: ['kept as it is'],
    summary: { year: 2024, total: 1500, count: 4, openingBalance: 9000, openingInvested: 500 },
    entries: [
      asha(income('2024-01-01', 5000)), asha(expense('2024-01-05', 700.5)), ravi(expense('2024-01-06', 400, 'Milk', 'GROCERIES')),
      ravi(expense('2024-03-01', 300)), asha(expense('2024-03-02', 99.5, 'Vegetables', 'GROCERIES')), ravi(investment('2024-03-03', 250)),
    ],
    entriesBefore: [ravi(expense('2023-02-01', 80)), asha(expense('2023-02-01', 1000))],
  }

  const report = dataOf(data, 'ravi')
  assert.deepEqual(report.categories, ['kept as it is'])
  assert.deepEqual(report.entries.map(({ amount }) => amount), [400, 300, 250])
  assert.deepEqual(report.summary, {
    year: 2024, total: 700, invested: 250, count: 2, previousTotal: 80, openingBalance: 0, openingInvested: 0,
    categories: [{ category: 'GROCERIES', total: 400 }, { category: 'HOUSING', total: 300 }],
    months: [400, 0, 300, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  })
  assert.deepEqual([report.previous.year, report.previous.total, report.previous.months[1]], [2023, 80, 80])

  // Its months work like those of everyone's ledger
  const march = monthOfYear(dataOf(data, 'asha'), 3)
  assert.deepEqual([march.summary.total, march.summary.count, march.previous.total], [99.5, 1, 0])
  assert.equal(periodFlow(march).spent, 99.5)

  assert.deepEqual(spentBy(data.entries, ['ravi', 'asha', 'mira']), [
    { name: 'asha', spent: 800 }, { name: 'ravi', spent: 700 }, { name: 'mira', spent: 0 },
  ])
})

test('the report on one person compares a year that still goes on with the same part of the one before', () => {
  const year = thisYear()
  const mine = (date, amount) => ({ ...expense(date, amount), by: 'asha' })
  const report = dataOf({
    summary: { year },
    entries: [mine(today(), 10)],
    entriesBefore: [mine(`${year - 1}-01-01`, 5), mine(`${year - 1}-12-31`, 7)],
  }, 'asha')
  assert.equal(report.summary.previousTotal, today().endsWith('12-31') ? 12 : 5)
  assert.equal(report.previous.total, 12)
})
