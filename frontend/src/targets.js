// How far the investments have come towards a target, and what it takes to get there. Gains and losses to come are left
// out, because nobody knows them.

import { dayOf, MONTHS, thisMonth, thisYear, today } from './format.js'
import { monthFlows, sumOf } from './insights.js'

const MONTHS_BACK = 12 // a whole year, so that a bonus or a yearly deposit counts, too
const A_BIT = 1e-6 // more than what gets lost in a division

export const now = () => ({ year: thisYear(), month: thisMonth(), day: dayOf({ date: today() }) })

/**
 * What the targets are measured by. worth: the money at the brokers or, as long as none was read, what was put in according
 * to the ledger. read: the brokers that were read. pace: none until the entries of this year are there.
 */
export function portfolioOf(data, brokers, { year, month }) {
  const read = brokers.filter(({ readAt }) => readAt)
  return {
    read,
    worth: read.length > 0 ? sumOf(read.flatMap(({ shares, cash }) => [shares, cash])) : putIn(data.years, year),
    pace: data.summary.year === year ? paceOf(data, month) : { usual: 0, soFar: 0 },
  }
}

/**
 * What goes into savings and investments in a month: what is usual, and how much it was in the current month so far. Usual
 * is the average of the last 12 full months, or of those since the first time.
 */
export function paceOf({ entriesBefore, entries }, month) {
  const all = [...monthFlows(entriesBefore), ...monthFlows(entries)].map(({ invested }) => invested)
  const now = 11 + month
  const full = all.slice(now - MONTHS_BACK, now)
  const first = full.findIndex((invested) => invested !== 0)
  const counted = first === -1 ? [all[now]] : full.slice(first)
  return { usual: sumOf(counted) / counted.length, soFar: all[now] }
}

/** Everything that was put into savings and investments until now, less what was taken out again. */
export function putIn(years, thisYear) {
  return sumOf(years.filter(({ year }) => year <= thisYear).map(({ invested }) => invested))
}

/**
 * How far investments with this worth are on the way to a target at the end of a year.
 * share: 0.84 for 84%, months: those that are left, with the current one, perMonth: what each of them needs,
 * ahead: the worth at the end of that year if the pace stays as it is, arrival: the month in which that is enough
 */
export function progressOf({ year, amount }, worth, { usual, soFar }, now) {
  const have = Math.max(0, worth)
  const toGo = Math.max(0, sumOf([amount, -have]))
  const months = (year - now.year) * 12 + 13 - now.month
  const thisMonth = Math.max(0, usual - soFar) // what usually still comes
  const ahead = usual > 0 ? sumOf([have, thisMonth, usual * (months - 1)]) : have
  return {
    share: have / amount,
    toGo,
    months,
    perMonth: toGo / months,
    ahead,
    arrival: toGo > 0 && ahead >= amount ? monthAfter(now, Math.max(0, Math.ceil((toGo - thisMonth) / usual - A_BIT))) : null,
  }
}

function monthAfter({ year, month }, count) {
  const index = month - 1 + count
  return { year: year + Math.floor(index / 12), month: (index % 12) + 1 }
}

/** Whole percent, but 100 only once a target is reached. */
export const percentOf = (share) => Math.floor(share * 100 + A_BIT)

/** "5 days", "8 months" or "4 years 2 months": what is left of the time until a year is over. */
export function timeLeft(year, now, daysLeft) {
  if (year === now.year && daysLeft < 60) return daysLeft === 0 ? 'Ends today' : counted(daysLeft, 'day')
  const months = (year - now.year) * 12 + 12 - now.month + (now.day <= 15 ? 1 : 0)
  return [counted(Math.floor(months / 12), 'year'), counted(months % 12, 'month')].filter(Boolean).join(' ')
}

const counted = (number, unit) => number > 0 && `${number} ${unit}${number === 1 ? '' : 's'}`

/** "this month", "in August" or "in August 2029" */
export function arrivalInWords({ year, month }, now) {
  if (year === now.year) return month === now.month ? 'this month' : `in ${MONTHS[month - 1]}`
  return `in ${MONTHS[month - 1]} ${year}`
}
