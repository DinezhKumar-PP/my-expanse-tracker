import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ledgerFor, NO_FILTERS, titleOf } from './ledger.js'

const income = (date, amount) => ({ type: 'income', category: 'INCOME', description: 'Salary', date, amount })
const expense = (date, amount, category, description) => ({ type: 'expense', category, description, date, amount })
const move = (type, date, amount) => ({ type, category: 'SAVINGS', description: 'Index fund', date, amount })

const LABELS = { INCOME: 'Income', SAVINGS: 'Savings and investments', GROCERIES: 'Groceries', HOUSING: 'Rent and housing' }
const ENTRIES = [
  income('2026-01-01', 1000),
  expense('2026-01-05', 250.5, 'GROCERIES', 'Weekly groceries'),
  expense('2026-03-02', 1000, 'HOUSING', 'House rent'),
  expense('2026-03-09', 49.5, 'GROCERIES', 'Vegetables'),
]

const linesOf = (ledger) => ledger.months.flatMap(({ days }) => days.flatMap(({ lines }) => lines))
const balances = (ledger) => linesOf(ledger).map((line) => line.balance)
const search = (text, entries = ENTRIES) => ledgerFor(entries, 500, { ...NO_FILTERS, search: text }, LABELS)

test('the newest entry is on top, and every balance is the one after that entry', () => {
  const ledger = ledgerFor(ENTRIES, 500, NO_FILTERS, LABELS)
  assert.deepEqual(linesOf(ledger).map(({ entry, change, balance }) => [entry.date, change, balance]), [
    ['2026-03-09', -4950, 20000], ['2026-03-02', -100000, 24950], ['2026-01-05', -25050, 124950], ['2026-01-01', 100000, 150000],
  ])
  assert.deepEqual([ledger.opening, ledger.cameIn, ledger.spent, ledger.invested, ledger.balance], [50000, 100000, 130000, 0, 20000])
  assert.equal(ledger.count, 4)
})

test('a year has its months, the latest first, with what came in and went out and the balance at the end', () => {
  assert.deepEqual(
    ledgerFor(ENTRIES, 500, NO_FILTERS, LABELS).months.map(({ key, cameIn, wentOut, balance }) => [key, cameIn, wentOut, balance]),
    [['2026-03', 0, 104950, 20000], ['2026-01', 100000, 25050, 124950]],
  )
})

test('entries of the same day stand together, with the balance at the end of that day', () => {
  const day = [income('2026-03-09', 100), expense('2026-03-09', 30, 'GROCERIES', 'Bread'), expense('2026-03-09', 20, 'GROCERIES', 'Milk')]
  const [{ days }] = ledgerFor([ENTRIES[2], ...day], 1000, NO_FILTERS, LABELS).months
  assert.deepEqual(days.map(({ key, balance, lines }) => [key, balance, lines.map(({ entry }) => entry.description)]), [
    ['2026-03-09', 5000, ['Milk', 'Bread', 'Salary']], ['2026-03-02', 0, ['House rent']],
  ])
  assert.deepEqual(days[0].lines.map(({ balance }) => balance), [5000, 7000, 10000])
})

test('a month without entries keeps the balance it begins with', () => {
  const { opening, balance, months, count } = ledgerFor([], 1249.5, NO_FILTERS, LABELS)
  assert.deepEqual([opening, balance, months, count], [124950, 124950, [], 0])
})

test('an expense without a description goes by its category', () => {
  const entries = [expense('2026-03-02', 1000, 'HOUSING', ''), expense('2026-03-09', 49.5, 'GROCERIES', 'Vegetables')]
  assert.deepEqual(entries.map((entry) => titleOf(entry, LABELS)), ['Rent and housing', 'Vegetables'])
})

test('the balance goes below zero when more is spent than there was', () => {
  assert.equal(ledgerFor(ENTRIES, 0, NO_FILTERS, LABELS).balance, -30000)
  assert.equal(ledgerFor(ENTRIES, -10.25, NO_FILTERS, LABELS).balance, -31025)
})

test('a search finds words in the description and the category, and the beginning of an amount', () => {
  const found = (text) => linesOf(search(text)).map(({ entry }) => entry.description)
  assert.deepEqual([found(' VEG '), found('housing'), found('income')], [['Vegetables'], ['House rent'], ['Salary']])
  assert.deepEqual([found('1000'), found('₹1,000'), found('250.'), found('49.50')], [['House rent', 'Salary'], ['House rent', 'Salary'], ['Weekly groceries'], ['Vegetables']])
  assert.deepEqual([found('50'), found('fuel')], [[], []])
})

test('a category or a search adds up only the entries it shows', () => {
  const groceries = ledgerFor(ENTRIES, 500, { ...NO_FILTERS, category: 'GROCERIES' }, LABELS)
  assert.deepEqual([groceries.isFiltered, groceries.count, groceries.spent, groceries.cameIn], [true, 2, 30000, 0])
  assert.equal(ledgerFor(ENTRIES, 500, NO_FILTERS, LABELS).isFiltered, false)
  assert.equal(ledgerFor(ENTRIES, 500, { ...NO_FILTERS, category: 'GROCERIES', search: 'veg' }, LABELS).spent, 4950)
  assert.deepEqual(ledgerFor(ENTRIES, 500, { ...NO_FILTERS, category: 'INCOME', search: 'veg' }, LABELS).months, [])
})

test('money put into savings leaves the cash without being spent, and comes back when it is taken out', () => {
  const ledger = ledgerFor([...ENTRIES, move('investment', '2026-04-01', 150), move('withdrawal', '2026-04-02', 40.5)], 500, NO_FILTERS, LABELS)
  assert.deepEqual(balances(ledger).slice(0, 3), [9050, 5000, 20000])
  assert.deepEqual([ledger.months[0].cameIn, ledger.months[0].wentOut], [4050, 15000])
  assert.deepEqual([ledger.cameIn, ledger.spent, ledger.invested, ledger.balance], [100000, 130000, 10950, 9050])
  assert.equal(ledger.opening + ledger.cameIn - ledger.spent - ledger.invested, ledger.balance)
})

test('paise add up exactly', () => {
  const tenPaise = Array.from({ length: 1000 }, () => income('2026-01-01', 0.1))
  assert.equal(ledgerFor([...tenPaise, expense('2026-01-02', 0.7, 'OTHER', 'Toffee')], 0.2, NO_FILTERS, LABELS).balance, 9950)
})

test('the ledger can show what belongs to one person', () => {
  const entries = ENTRIES.map((entry, index) => ({ ...entry, by: index % 2 ? 'ravi' : 'asha' }))
  const ravis = ledgerFor(entries, 500, { ...NO_FILTERS, by: 'ravi' }, LABELS)
  assert.deepEqual([ravis.isFiltered, ravis.count, ravis.spent, ravis.cameIn], [true, 2, 30000, 0])
  assert.equal(ledgerFor(entries, 500, { ...NO_FILTERS, by: 'ravi', search: 'veg' }, LABELS).spent, 4950)
  assert.equal(search('ravi', entries).count, 0) // a name is not searched for, since one's own would find everything
})
