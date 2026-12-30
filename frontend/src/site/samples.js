// The amounts on the website. They are made up, and there to be played with.

import { thisMonth, thisYear } from '../format.js'

export const CATEGORIES = [
  ['HOUSING', 'Housing'], ['GROCERIES', 'Groceries'], ['EATING_OUT', 'Eating out'], ['TRANSPORT', 'Transport'],
  ['BILLS', 'Bills'], ['SHOPPING', 'Shopping'], ['HEALTH', 'Health'], ['EDUCATION', 'Education'], ['TRAVEL', 'Travel'],
  ['ENTERTAINMENT', 'Entertainment'], ['POCKET_MONEY', 'Pocket money'], ['EMI', 'EMI'], ['OTHER', 'Other'],
].map(([code, label]) => ({ code, label }))

export const LABELS = Object.fromEntries(CATEGORIES.map(({ code, label }) => [code, label]))

export const NOW = { year: thisYear(), month: thisMonth() }

/** What a month was spent on, and the one before it. */
export const MONTH = {
  HOUSING: 18000, GROCERIES: 7400, EATING_OUT: 5200, TRANSPORT: 3100, BILLS: 2900, SHOPPING: 6300,
  HEALTH: 1200, EDUCATION: 2500, TRAVEL: 4800, ENTERTAINMENT: 1900, POCKET_MONEY: 2000, EMI: 3200, OTHER: 700,
}
export const MONTH_BEFORE = {
  HOUSING: 18000, GROCERIES: 6100, EATING_OUT: 7300, TRANSPORT: 2200, BILLS: 3300, SHOPPING: 3900,
  HEALTH: 2400, EDUCATION: 2500, TRAVEL: 1500, ENTERTAINMENT: 2700, POCKET_MONEY: 1500, EMI: 3200, OTHER: 400,
}

/** What can be thrown into the glass. */
export const CAME_IN = 50000
export const THINGS = [
  { category: 'HOUSING', name: 'Rent', amount: 18000 },
  { category: 'GROCERIES', name: 'Groceries', amount: 3200 },
  { category: 'EATING_OUT', name: 'Dinner out', amount: 1400 },
  { category: 'TRANSPORT', name: 'Taxi', amount: 380 },
  { category: 'SHOPPING', name: 'Shopping', amount: 4600 },
  { category: 'BILLS', name: 'Electricity', amount: 1900 },
  { category: 'TRAVEL', name: 'Flight', amount: 9800 },
  { category: 'ENTERTAINMENT', name: 'Movie night', amount: 900 },
]

/** A few days in the ledger, the oldest first. */
export const LINES = [
  { category: 'INCOME', title: 'Salary', amount: 64000 },
  { category: 'HOUSING', title: 'House rent', amount: -18000 },
  { category: 'GROCERIES', title: 'Groceries', amount: -2340 },
  { category: 'SAVINGS', title: 'SIP', amount: -10000 },
  { category: 'EATING_OUT', title: 'Dinner with friends', amount: -1450 },
  { category: 'TRANSPORT', title: 'Taxi', amount: -380 },
  { category: 'INCOME', title: 'Shoes returned', amount: 2200 },
  { category: 'BILLS', title: 'Electricity', amount: -1860 },
]

/** How much of every 100 was kept, month by month. */
export const KEPT = [8, 14, 11, 22, 27, 19, 33, 38, 30, 44, 51, 60]
