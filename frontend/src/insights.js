// What the overview and the spending wheel say about a year, worked out from its ledger entries.
// Amounts are added up in paise, which keeps the sums exact, and returned in rupees.

import { dayOfYear, daysIn, monthOf } from './format.js'

const toPaise = (rupees) => Math.round(rupees * 100)
const clamp = (number) => Math.min(1, Math.max(0, number))

export const sumOf = (amounts) => amounts.reduce((paise, amount) => paise + toPaise(amount), 0) / 100

/** Adds up entries in groups: groupOf gives an entry's place in the list. */
function flows(entries, length, groupOf) {
  const list = Array.from({ length }, () => ({ income: 0, expense: 0, investment: 0, withdrawal: 0, count: 0 }))
  for (const entry of entries) {
    const flow = list[groupOf(entry)]
    flow[entry.type] += toPaise(entry.amount)
    flow.count += 1
  }
  return list.map(({ income, expense, investment, withdrawal, count }) => ({
    cameIn: income / 100,
    spent: expense / 100,
    invested: (investment - withdrawal) / 100,
    kept: (income - expense) / 100,
    count,
  }))
}

/**
 * What came in, was spent, invested and kept over the whole year. Money that was put into savings or investments has
 * only moved, so it counts as kept, and not as spent. The rest of what was kept is cash.
 */
export const yearFlow = (entries) => flows(entries, 1, () => 0)[0]

/**
 * The same for each month, January first, with the cash before and after it. What is left at the end of a month is
 * carried over into the next one. It is not income there, because it came in earlier.
 */
export function monthFlows(entries, opening = 0) {
  let cash = toPaise(opening)
  return flows(entries, 12, (entry) => monthOf(entry) - 1).map((flow) => {
    const before = cash
    cash += toPaise(flow.kept) - toPaise(flow.invested)
    return { ...flow, before: before / 100, after: cash / 100 }
  })
}

/** The same for each day, 1 January first. */
export const dayFlows = (entries, year) => flows(entries, daysIn(year), (entry) => dayOfYear(entry.date) - 1)

/** 0.31 when ₹31 of every ₹100 that came in was kept. Below zero when more was spent, null without income. */
export function keptShare({ cameIn, kept }) {
  return cameIn > 0 ? kept / cameIn : null
}

/** How much of what was kept is invested, from 0 to 1. */
export function investedPart({ kept, invested }) {
  return kept > 0 ? clamp(invested / kept) : 0
}

/** What a month or a year comes down to: an amount, if there is one to show, and the word after it. */
export function resultOf({ count, cameIn, spent, kept }) {
  if (count === 0) return { amount: null, words: 'Nothing yet' }
  if (cameIn === 0) return { amount: spent, words: 'spent' }
  return kept < 0 ? { amount: -kept, words: 'over' } : { amount: kept, words: 'kept' }
}

/** The years before the given one, latest first: what each of them comes down to, and what was spent in its months. */
export function pastYears(years, thisYear) {
  return years
    .filter(({ year }) => year < thisYear)
    .map(({ year, income, total, invested, months }) => ({
      year, months, flow: { cameIn: income, spent: total, invested, kept: sumOf([income, -total]) },
    }))
    .reverse()
}

/** How far along kept money is towards a share that is hard to beat. 0 is nothing kept, 1 is 60% or more. */
export function brightness(flow) {
  return clamp((keptShare(flow) ?? 0) / 0.6)
}

/** How high the sun stands over the lake: 0 is night and 1 is full day. The first rupees kept lift it fastest. */
export const sunHeight = (flow) => brightness(flow) ** 0.7

/**
 * How full a month's glass is. It holds what came in that month. When more is spent, money left over from earlier months
 * pays the rest, and the glass only runs over when that is used up as well. Without income the glass holds the money
 * that was left over or, without that either, what is usually spent.
 */
export function glassOf(months, month) {
  const { cameIn, spent, before } = months[month - 1]
  const leftOver = Math.max(0, before)
  const had = sumOf([cameIn, leftOver])
  if (had === 0) {
    const spending = months.filter((flow) => flow.spent > 0)
    const usual = spending.reduce((total, flow) => total + flow.spent, 0) / (spending.length || 1)
    return { holds: usual, of: 'usual', share: usual > 0 ? spent / usual : 0, fromBefore: 0, over: 0 }
  }
  const holds = cameIn || leftOver
  const over = Math.max(0, sumOf([spent, -had]))
  return {
    holds,
    of: cameIn > 0 ? 'income' : 'leftOver',
    share: over > 0 ? spent / had : Math.min(1, spent / holds),
    fromBefore: cameIn > 0 ? Math.max(0, sumOf([spent, -cameIn, -over])) : 0,
    over,
  }
}

/** The next round sum above a balance: 4,68,243 climbs to 5,00,000. */
export function nextRoundSum(balance) {
  if (balance < 0) return 0
  if (balance < 1000) return 1000
  const unit = 10 ** Math.floor(Math.log10(balance))
  const step = balance < 2 * unit ? unit / 2 : unit
  return (Math.floor(balance / step) + 1) * step
}

/**
 * Everything kept so far, in cash and in investments together: what a year opened with, what it is now, and the least
 * it was in between. Moving money from one to the other changes nothing here.
 */
export function keptSoFar(entries, opening) {
  let balance = toPaise(opening)
  let lowest = balance
  for (const { type, amount } of entries) {
    if (type === 'income') balance += toPaise(amount)
    if (type === 'expense') balance -= toPaise(amount)
    lowest = Math.min(lowest, balance)
  }
  return { opening, balance: balance / 100, lowest: lowest / 100 }
}

/**
 * The climb on the mountain card. A finished year climbs from its opening to its closing balance. This year
 * climbs to the next round sum, or back to where it began when the balance has slipped below that.
 */
export function climbOf({ opening, balance, lowest, finished }) {
  const slipped = balance < opening
  if (finished) return { from: opening, to: balance, progress: slipped ? 0 : 1, slipped, left: 0 }
  const from = slipped ? Math.min(lowest, balance) : opening
  const to = slipped ? opening : nextRoundSum(balance)
  return { from, to, progress: to > from ? clamp((balance - from) / (to - from)) : 0, slipped, left: to - balance }
}

/** One category over a year: what went into it each month, its largest entry, and what was taken out again. */
export function categoryYear(entries, category) {
  const own = entries.filter((entry) => entry.category === category && entry.type !== 'withdrawal')
  const back = entries.filter((entry) => entry.category === category && entry.type === 'withdrawal')
  const largest = own.reduce((top, entry) => (!top || entry.amount > top.amount ? entry : top), null)
  return {
    months: monthFlows(own).map(({ spent, invested }) => spent + invested),
    largest,
    count: own.length,
    takenOut: sumOf(back.map((entry) => entry.amount)),
  }
}
