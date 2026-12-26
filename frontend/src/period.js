// What is on screen is a period: a year, or one month of it. { year, month }, where a whole year has no month.

import { dayOf, dayOfYear, daysIn, daysInMonth, MONTHS, thisMonth, thisYear, today } from './format.js'

/** 'past' once it is over, 'ahead' before it has begun, 'now' in between. */
export function timeOf({ year, month }) {
  const start = month ? `${year}-${String(month).padStart(2, '0')}` : String(year)
  const now = today().slice(0, start.length)
  if (start === now) return 'now'
  return start < now ? 'past' : 'ahead'
}

/** "March" or "2025", for places that show the year anyway. */
export const nameOf = ({ year, month }) => (month ? MONTHS[month - 1] : String(year))

/** "Mar" or "2025", for places without much room. */
export const shortNameOf = ({ year, month }) => (month ? MONTHS[month - 1].slice(0, 3) : String(year))

/** "March", "March 2025" when that is not this year, or "2025". */
export function fullNameOf({ year, month }) {
  return month && year !== thisYear() ? `${MONTHS[month - 1]} ${year}` : nameOf({ year, month })
}

/** The month before a month, or the year before a year. */
export function periodBefore({ year, month }) {
  if (!month) return { year: year - 1 }
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
}

/** How many days it has, and how many of them have begun. */
export function daysOf({ year, month }) {
  const all = month ? daysInMonth(year, month) : daysIn(year)
  const time = timeOf({ year, month })
  if (time !== 'now') return { all, begun: time === 'past' ? all : 0 }
  return { all, begun: month ? dayOf({ date: today() }) : dayOfYear(today()) }
}

/** The day of it that is nearest to today. New entries start with this date. */
export function nearestDay({ year, month }) {
  const [first, last] = [month ?? 1, month ?? 12].map((number) => `${year}-${String(number).padStart(2, '0')}`)
  const [start, end] = [`${first}-01`, `${last}-${daysInMonth(year, month ?? 12)}`]
  if (today() < start) return start
  return today() > end ? end : today()
}

/** The month that a year opens with: the current one or, in any other year, none of them but the whole year. */
export const firstShown = (year) => (year === thisYear() ? thisMonth() : null)
