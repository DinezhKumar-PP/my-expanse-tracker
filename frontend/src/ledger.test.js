import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ledgerFor, NO_FILTERS, titleOf } from './ledger.js'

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

test('a month of its own starts from the balance it is given', () => {
  const march = ledgerFor(ENTRIES.slice(2), 1249.5, NO_FILTERS)
  assert.deepEqual([march.opening, march.debit, march.credit, march.balance], [124950, 104950, 0, 20000])
  assert.deepEqual([march.pages.length, balances(march)], [1, [24950, 20000]])

  const february = ledgerFor([], 1249.5, NO_FILTERS)
  assert.deepEqual([february.opening, february.balance, february.pages], [124950, 124950, []])
})

test('an expense without a description goes by its category', () => {
  const labels = { GROCERIES: 'Groceries', HOUSING: 'Rent and housing' }
  const entries = [expense('2026-03-02', 1000, 'HOUSING', ''), expense('2026-03-09', 49.5, 'GROCERIES', 'Vegetables')]
  assert.deepEqual(entries.map((entry) => titleOf(entry, labels)), ['Rent and housing', 'Vegetables'])
  const found = (search) => balances(ledgerFor(entries, 0, { ...NO_FILTERS, search }, labels))
  assert.deepEqual([found('rent'), found('veg'), found('fuel')], [[-100000], [-4950], []])
})

test('the balance goes below zero when more is spent than came in', () => {
  assert.equal(ledgerFor(ENTRIES, 0, NO_FILTERS).balance, -30000)
  assert.equal(ledgerFor(ENTRIES, -10.25, NO_FILTERS).balance, -31025)
})

test('a category or a search adds up only the entries it shows', () => {
  const groceries = ledgerFor(ENTRIES, 500, { ...NO_FILTERS, category: 'GROCERIES' })
  assert.deepEqual(balances(groceries), [-25050, -30000])
  assert.deepEqual([groceries.isFiltered, ledgerFor(ENTRIES, 500, NO_FILTERS).isFiltered], [true, false])

  assert.deepEqual(balances(ledgerFor(ENTRIES, 500, { ...NO_FILTERS, search: ' VEG ' })), [-4950])
  assert.deepEqual(balances(ledgerFor(ENTRIES, 500, { category: 'GROCERIES', search: 'veg' })), [-4950])
  assert.deepEqual(ledgerFor(ENTRIES, 500, { category: 'INCOME', search: 'veg' }).pages, [])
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

test('the ledger can show what belongs to one person', () => {
  const entries = ENTRIES.map((entry, index) => ({ ...entry, by: index % 2 ? 'ravi' : 'asha' }))
  const ravis = ledgerFor(entries, 500, { ...NO_FILTERS, by: 'ravi' }, {})
  assert.deepEqual([ravis.isFiltered, ravis.debit, ravis.credit, ravis.balance], [true, 30000, 0, -30000])
  const both = ledgerFor(entries, 500, { ...NO_FILTERS, by: 'ravi', search: 'veg' }, {})
  assert.deepEqual([both.debit, both.pages.length], [4950, 1])
})
