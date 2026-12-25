import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ledgerFor, NO_FILTERS } from './ledger.js'

const income = (date, amount) => ({ type: 'income', category: 'INCOME', description: 'Salary', date, amount })
const expense = (date, amount, category, description) => ({ type: 'expense', category, description, date, amount })

const ENTRIES = [
  income('2026-01-01', 1000),
  expense('2026-01-05', 250.5, 'GROCERIES', 'Weekly groceries'),
  expense('2026-03-02', 1000, 'HOUSING', 'House rent'),
  expense('2026-03-09', 49.5, 'GROCERIES', 'Vegetables'),
]

const balances = (ledger) => ledger.pages.flatMap((page) => page.lines.map((line) => line.balance))

test('a year starts from its opening balance and has one page per month', () => {
  const ledger = ledgerFor(ENTRIES, 500, NO_FILTERS)
  assert.equal(ledger.opening, 50000)
  assert.deepEqual(balances(ledger), [150000, 124950, 24950, 20000])
  assert.deepEqual(
    ledger.pages.map(({ key, debit, credit, balance }) => [key, debit, credit, balance]),
    [['2026-01', 25050, 100000, 124950], ['2026-03', 104950, 0, 20000]],
  )
  assert.deepEqual([ledger.debit, ledger.credit, ledger.balance], [130000, 100000, 20000])
})

test('a month brings forward the balance of the months before it', () => {
  const march = ledgerFor(ENTRIES, 500, { ...NO_FILTERS, month: 3 })
  assert.equal(march.opening, 124950)
  assert.deepEqual(balances(march), [24950, 20000])
  assert.deepEqual([march.debit, march.credit], [104950, 0])

  const february = ledgerFor(ENTRIES, 500, { ...NO_FILTERS, month: 2 })
  assert.equal(february.opening, 124950)
  assert.deepEqual(february.pages, [])
})

test('the balance goes below zero when more is spent than came in', () => {
  assert.equal(ledgerFor(ENTRIES, 0, NO_FILTERS).balance, -30000)
  assert.equal(ledgerFor(ENTRIES, -10.25, NO_FILTERS).balance, -31025)
})

test('a category or a search adds up only the entries it shows', () => {
  const groceries = ledgerFor(ENTRIES, 500, { ...NO_FILTERS, category: 'GROCERIES' })
  assert.deepEqual(balances(groceries), [-25050, -30000])
  assert.equal(groceries.kind, 'matches')

  assert.deepEqual(balances(ledgerFor(ENTRIES, 500, { ...NO_FILTERS, search: ' VEG ' })), [-4950])
  assert.deepEqual(balances(ledgerFor(ENTRIES, 500, { month: 1, category: 'INCOME', search: '' })), [100000])
})

test('money put into savings leaves the cash, and comes back when it is taken out', () => {
  const move = (type, date, amount) => ({ type, category: 'SAVINGS', description: 'Index fund', date, amount })
  const ledger = ledgerFor([...ENTRIES, move('investment', '2026-04-01', 150), move('withdrawal', '2026-04-02', 40.5)], 500, NO_FILTERS)
  assert.deepEqual(balances(ledger).slice(-3), [20000, 5000, 9050])
  assert.deepEqual([ledger.pages.at(-1).debit, ledger.pages.at(-1).credit], [15000, 4050])

  const moves = ledgerFor(ledger.pages.flatMap((page) => page.lines.map((line) => line.entry)), 500, { ...NO_FILTERS, category: 'SAVINGS' })
  assert.deepEqual(balances(moves), [-15000, -10950])
})

test('paise add up exactly', () => {
  const tenPaise = Array.from({ length: 1000 }, () => income('2026-01-01', 0.1))
  assert.equal(ledgerFor([...tenPaise, expense('2026-01-02', 0.7, 'OTHER', 'Toffee')], 0.2, NO_FILTERS).balance, 9950)
})
