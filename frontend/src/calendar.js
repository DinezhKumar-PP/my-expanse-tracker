// The days and weeks behind the date picker. Dates are "2026-12-25", counted in UTC as in format.js.

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const partsOf = (date) => date.split('-').map(Number)
const inUtc = (year, month, day) => new Date(Date.UTC(year, month - 1, day))
const toDate = (time) => time.toISOString().slice(0, 10)

/** The date some days later, or earlier if days is negative. */
export function addDays(date, days) {
  const [year, month, day] = partsOf(date)
  return toDate(inUtc(year, month, day + days))
}

/** The same day some months later. A month that is too short for it gives its last day. */
export function addMonths(date, months) {
  const [year, month, day] = partsOf(date)
  const lastDay = inUtc(year, month + months + 1, 0).getUTCDate()
  return toDate(inUtc(year, month + months, Math.min(day, lastDay)))
}

/** 0 for a Sunday to 6 for a Saturday. */
export function dayOfWeek(date) {
  return inUtc(...partsOf(date)).getUTCDay()
}

/** The weeks that have a day in the month of a date. They are whole, from Sunday to Saturday. */
export function weeksOf(date) {
  const month = date.slice(0, 7)
  const weeks = []
  let day = addDays(`${month}-01`, -dayOfWeek(`${month}-01`))
  do {
    weeks.push(WEEKDAYS.map((_, index) => addDays(day, index)))
    day = addDays(day, 7)
  } while (day.startsWith(month))
  return weeks
}
