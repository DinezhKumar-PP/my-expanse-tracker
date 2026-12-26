// Expenses that come back every month. The backend only stores what is special about a month: that it is paid, or has an
// amount of its own. All the others follow from the monthly expense. A month is given as "2026-12".

import { addDays, addMonths } from './calendar.js'
import { daysInMonth, shortDate, today, yearOf } from './format.js'
import { fullNameOf, timeOf } from './period.js'

const thisMonth = () => today().slice(0, 7)

export const periodOf = (month) => ({ year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) })
export const monthOf = ({ year, month }) => `${year}-${String(month).padStart(2, '0')}`
/** "January", or "January 2027" when that is not this year. */
export const nameOfMonth = (month) => fullNameOf(periodOf(month))
/** The month some months later, or earlier if the number is negative. */
export const monthAfter = (month, count = 1) => addMonths(`${month}-01`, count).slice(0, 7)

/** The day of a month on which something is due. A month that is too short for the day has it on its last one. */
function dueIn(month, day) {
  const { year, month: number } = periodOf(month)
  return `${month}-${String(Math.min(day, daysInMonth(year, number))).padStart(2, '0')}`
}

/**
 * What a monthly expense comes to in a month, or null if it does not go that far: { item, month, amount, date, state }.
 * It is 'paid' on the date, or it is 'due', 'overdue', still 'ahead', or there is 'nothing' to pay.
 */
export function paymentIn(item, month) {
  if (month < item.firstMonth || (item.lastMonth && month > item.lastMonth)) return null
  const own = item.months.find((other) => other.month === month)
  const payment = { item, month, amount: own?.amount ?? item.amount, date: dueIn(month, item.dueDay) }
  if (own?.paidOn) return { ...payment, date: own.paidOn, state: 'paid' }
  if (payment.amount === 0) return { ...payment, state: 'nothing' }
  if (month > thisMonth()) return { ...payment, state: 'ahead' }
  return { ...payment, state: payment.date < today() ? 'overdue' : 'due' }
}

/** "Due tomorrow", "Overdue since 5 Nov" or "Paid on 1 Dec", where the date stays in one line. */
export function whenOf({ date, state }) {
  const day = shortDate({ date }).replace(' ', '\u00a0')
  if (state === 'nothing') return 'Nothing to pay'
  if (state === 'paid') return `Paid on ${day}`
  if (state === 'overdue') return `Overdue since ${day}${date.slice(0, 4) === today().slice(0, 4) ? '' : ` ${yearOf({ date })}`}`
  return `Due ${{ [today()]: 'today', [addDays(today(), 1)]: 'tomorrow' }[date] ?? day}`
}

export const paymentsIn = (items, month) => items.map((item) => paymentIn(item, month)).filter(Boolean)

/** Whether any of them comes back in a year. */
export const areIn = (items, year) => items.some(({ firstMonth, lastMonth }) =>
  firstMonth <= `${year}-12` && (!lastMonth || lastMonth >= `${year}-01`))

/**
 * What still has to be paid in a month or a year. While that is the current one, it goes up to this month and includes what
 * is left from any time before. What is ahead has its estimates.
 */
export function remindersFor(items, period) {
  const isNow = timeOf(period) === 'now'
  const from = isNow ? '' : monthOf({ year: period.year, month: period.month ?? 1 })
  const to = isNow ? thisMonth() : monthOf({ year: period.year, month: period.month ?? 12 })
  return items
    .flatMap((item) => {
      const payments = []
      for (let month = item.firstMonth > from ? item.firstMonth : from; month <= to; month = monthAfter(month)) {
        payments.push(paymentIn(item, month))
      }
      return payments
    })
    .filter((payment) => payment && payment.state !== 'paid' && payment.state !== 'nothing')
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Which month each expense was paid for, by the id of the expense: { item, month }. Those can't be changed in the ledger. */
export function paidMonths(items) {
  return new Map(items.flatMap((item) => item.months
    .filter(({ expenseId }) => expenseId)
    .map(({ month, expenseId }) => [expenseId, { item, month }])))
}

/**
 * What becomes of an expense that is to come back every month from a date on, up to a month or without an end. All that is
 * due by today counts as paid: { paidUntil, next }, where next is the first month with a reminder. Either can be null.
 */
export function startOf(date, until) {
  const first = date.slice(0, 7)
  const day = Number(date.slice(8))
  let next = first
  while (dueIn(next, day) <= today() && !(until && next > until)) next = monthAfter(next)
  return { paidUntil: next > first ? monthAfter(next, -1) : null, next: until && next > until ? null : next }
}
