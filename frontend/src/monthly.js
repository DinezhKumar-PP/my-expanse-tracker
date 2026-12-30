// Expenses that come back every month. The backend only stores what is special about a month: that it is paid, or has an
// amount of its own. All the others follow from the monthly expense. A month is given as "2026-12".

import { addDays, addMonths } from './calendar.js'
import { daysInMonth, shortDate, today, yearOf } from './format.js'
import { sumOf } from './insights.js'
import { fullNameOf, nameOf, timeOf } from './period.js'

const DAYS_BEFORE = 3 // when the first notification comes, see ReminderService in the backend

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

/** What all of them come to in the months from one to another, the earliest first. */
function paymentsFrom(items, from, to) {
  return items
    .flatMap((item) => {
      const payments = []
      for (let month = item.firstMonth > from ? item.firstMonth : from; month <= to; month = monthAfter(month)) {
        payments.push(paymentIn(item, month))
      }
      return payments
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))
}

const isOpen = ({ state }) => state !== 'paid' && state !== 'nothing'
const openIn = (items, from, to) => paymentsFrom(items, from, to).filter(isOpen)

/** The first and the last month of a period. */
const endsOf = ({ year, month }) => [monthOf({ year, month: month ?? 1 }), monthOf({ year, month: month ?? 12 })]

/**
 * What still has to be paid in a month or a year. While that is the current one, it goes up to this month and includes what
 * is left from any time before. What is ahead has its estimates.
 */
export function remindersFor(items, period) {
  if (timeOf(period) === 'now') return openIn(items, '', thisMonth())
  return openIn(items, ...endsOf(period))
}

/**
 * What comes back every month within a month or a year. next has the first payment of each that is not paid yet, the earliest
 * first. paid, open and soon are sums: what is paid, what is still open and, of that, what is due soon. That is in `month`, the
 * current one or, in a year ahead, the first with something to pay. hasEstimates says whether some of what is open is for a
 * month that is still ahead.
 */
export function comingIn(items, period) {
  const payments = paymentsFrom(items, ...endsOf(period))
  const open = payments.filter(isOpen)
  const month = timeOf(period) === 'now' ? thisMonth() : open[0]?.month
  const sum = (some) => sumOf(some.map(({ amount }) => amount))
  return {
    next: open.filter(({ item }, index) => open.findIndex((other) => other.item === item) === index),
    month,
    paid: sum(payments.filter(({ state }) => state === 'paid')),
    open: sum(open),
    soon: sum(open.filter((payment) => payment.month === month)),
    hasEstimates: open.some(({ state }) => state === 'ahead'),
  }
}

/** What the open sum of comingIn is called: "Estimated for 2027", or "Still to pay for May" once none of it is ahead. */
export function nameOfOpen({ paid, hasEstimates }, period) {
  if (!hasEstimates) return `Still to pay for ${nameOf(period)}`
  return `Estimated for ${paid > 0 ? 'the rest of ' : ''}${nameOf(period)}`
}

/** What has to be paid about now, whatever is on screen: all that is overdue, and what is due within the next days. */
export function dueSoon(items) {
  const last = addDays(today(), DAYS_BEFORE)
  return openIn(items, '', last.slice(0, 7)).filter(({ date }) => date <= last)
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
