import assert from 'node:assert/strict'
import { test } from 'node:test'
import { thisYear } from './format.js'
import { investedThen } from './investments.js'

const ALONE = { id: 1, name: '', owner: 'asha', members: [{ username: 'asha', joined: true }] }
const HOME = { id: 2, name: 'Home', owner: 'asha', members: ['asha', 'ravi'].map((username) => ({ username, joined: true })) }
const entry = (date, amount, type = 'investment', by = 'asha') => ({ by, date, amount, type })
const end = (month, shares, cash = 0) => ({ month, shares, cash })
const at = (code, ...months) => ({ code, label: code, months })
const lookedAtBy = (username, ...brokers) => ({ username, brokers })
const amounts = ({ lately }) => lately.map(({ year, month, amount }) => [month ? `${year}-${month}` : year, amount])

// 100 was put in before 2025, 30 in November, 10.5 in December, 200 in January 2026, and 60 was taken out in April
const DATA = {
  years: [{ year: 2024, invested: 100 }, { year: 2025, invested: 40.5 }, { year: 2026, invested: 140 }],
  entriesBefore: [entry('2025-11-30', 30), entry('2025-12-21', 10.5), entry('2025-12-22', 900, 'expense')],
  entries: [entry('2026-01-20', 200), entry('2026-04-02', 60, 'withdrawal'), entry('2026-04-03', 5000, 'income')],
  pastTargets: [],
}

test('without a broker, every month and year has what was put in until its end', () => {
  const none = lookedAtBy('asha', at('GROWW'), at('DHAN'))
  assert.deepEqual(amounts(investedThen(ALONE, DATA, none, { year: 2026, month: 1 })),
    [['2025-11', 130], ['2025-12', 140.5], ['2026-1', 340.5]])
  assert.deepEqual(amounts(investedThen(ALONE, DATA, none, { year: 2026, month: 5 })),
    [['2026-3', 340.5], ['2026-4', 280.5], ['2026-5', 280.5]])
  assert.deepEqual(amounts(investedThen(ALONE, DATA, none, { year: 2026, month: null })), [[2024, 100], [2025, 140.5], [2026, 280.5]])
  assert.equal(investedThen(ALONE, { ...DATA, years: [{ year: 2025, invested: -7 }] }, none, { year: 2025 }).lately[2].amount, 0)
})

test('once a broker was read, every month keeps what was there, also those nobody looked at and those still ahead', () => {
  const mine = lookedAtBy('asha', at('GROWW', end('2026-02', 1000, 84.5), end('2026-04', 1200, 80)), at('DHAN', end('2026-04', 50)), at('INDMONEY'))
  assert.deepEqual(amounts(investedThen(ALONE, DATA, mine, { year: 2026, month: 3 })),
    [['2026-1', 340.5], ['2026-2', 1084.5], ['2026-3', 1084.5]])
  assert.deepEqual(amounts(investedThen(ALONE, DATA, mine, { year: 2026, month: 5 })),
    [['2026-3', 1084.5], ['2026-4', 1330], ['2026-5', 1330]])
  assert.deepEqual(amounts(investedThen(ALONE, { ...DATA, entriesBefore: DATA.entries, entries: [] }, mine, { year: 2027, month: 1 })),
    [['2026-11', 1330], ['2026-12', 1330], ['2027-1', 1330]])
  assert.deepEqual(amounts(investedThen(ALONE, DATA, mine, { year: 2027 })), [[2025, 140.5], [2026, 1330], [2027, 1330]])
})

test('what someone entered for the end of a year counts, and the ledger goes on from there', () => {
  const data = { ...DATA, pastTargets: [{ year: 2025, amount: 600, worth: 500 }, { year: 2024, amount: 90, worth: null }] }
  assert.deepEqual(amounts(investedThen(ALONE, data, lookedAtBy('asha', at('GROWW')), { year: 2026, month: 1 })),
    [['2025-11', 130], ['2025-12', 500], ['2026-1', 700]])
  const read = lookedAtBy('asha', at('GROWW', end('2025-12', 480), end('2026-01', 650)))
  assert.deepEqual(amounts(investedThen(ALONE, data, read, { year: 2026, month: 1 })), [['2025-11', 130], ['2025-12', 500], ['2026-1', 650]])
  assert.deepEqual(amounts(investedThen(ALONE, data, read, { year: 2026 })), [[2024, 100], [2025, 500], [2026, 650]])
})

test('the sample amounts were less by what was put in since', () => {
  const [year, before] = [thisYear(), thisYear() - 1]
  const data = {
    years: [{ year: before, invested: 100 }, { year, invested: 40 }], entries: [entry(`${year}-01-05`, 40)], entriesBefore: [], pastTargets: [],
  }
  const samples = { ...lookedAtBy('asha', { code: 'GROWW', shares: 900, cash: 50 }, { code: 'DHAN', shares: 50, cash: 0 }), areSamples: true }
  assert.deepEqual(amounts(investedThen(ALONE, data, samples, { year })), [[year - 2, 860], [before, 960], [year, 1000]])
})

test('in a joint profile, someone’s brokers count from the month on in which they were added', () => {
  const data = {
    ...DATA,
    entries: [...DATA.entries, entry('2026-02-02', 25, 'investment', 'ravi')],
    contributions: {
      added: [{ username: 'asha', since: '2026-03', brokers: [at('GROWW', end('2026-03', 1000))] }],
      ledger: [{ by: 'asha', year: 2025, invested: 40.5 }, { by: 'asha', year: 2026, invested: 140 }, { by: 'ravi', year: 2026, invested: 25 }],
    },
  }
  const march = { year: 2026, month: 3 }
  const seenByRavi = investedThen(HOME, data, lookedAtBy('ravi', at('GROWW', end('2026-02', 7777))), march) // which he did not add
  assert.deepEqual(seenByRavi.lately.map((item) => [item.amount, item.amounts]), [[240.5, [240.5, 0]], [265.5, [240.5, 25]], [1025, [1000, 25]]])
  assert.deepEqual(seenByRavi.people.map(({ name, amount }) => [name, amount]), [['asha', 1000], ['ravi', 25]])

  // One's own are newer on the page than what the backend knew, and go back further than what the others see
  const own = lookedAtBy('asha', at('GROWW', end('2026-01', 800), end('2026-03', 1100)))
  assert.deepEqual(investedThen(HOME, data, own, march).lately.map((item) => item.amount), [240.5, 265.5, 1125])
  assert.deepEqual(investedThen(HOME, data, { username: 'asha', brokers: null }, march).lately.map((item) => item.amount), [240.5, 265.5, 1025])

  const visitor = { ...lookedAtBy('asha', { code: 'GROWW', shares: 900, cash: 50 }), areSamples: true } // of the demo
  assert.deepEqual(investedThen(HOME, data, visitor, march).lately.map((item) => item.amount), [240.5, 265.5, 265.5])
})

test('who has left a joint profile only shows where something of theirs is left', () => {
  const contributions = { added: [], ledger: [{ by: 'tara', year: 2025, invested: 10.5 }] }
  const data = { ...DATA, entriesBefore: [entry('2025-12-21', 10.5, 'investment', 'tara')], entries: [], contributions }
  const names = (period) => investedThen(HOME, data, lookedAtBy('asha', at('GROWW')), period).people.map(({ name }) => name)
  assert.deepEqual(names({ year: 2026, month: 1 }), ['asha', 'ravi', 'tara'])
  assert.deepEqual(names({ year: 2025, month: 11 }), ['asha', 'ravi'])
})
