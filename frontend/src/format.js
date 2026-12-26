export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const rupeesAndPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const twoDecimals = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₹1,24,000 or ₹1,240.50: paise only when there are some. */
export function money(amount) {
  const rounded = Math.round(amount * 100) / 100
  return (Number.isInteger(rounded) ? rupees : rupeesAndPaise).format(rounded)
}

/** ₹950, ₹45K, ₹1.2L, ₹3Cr: for chart labels, where the full amount does not fit. */
export function shortMoney(amount) {
  if (amount < 0) return `-${shortMoney(-amount)}`
  const [size, unit] = amount >= 1e7 ? [1e7, 'Cr'] : amount >= 1e5 ? [1e5, 'L'] : amount >= 1e3 ? [1e3, 'K'] : [1, '']
  return `₹${Number((amount / size).toFixed(size === 1e3 ? 1 : 2))}${unit}`
}

/** 1,24,000.00 from an amount in paise. A ledger always shows both decimals, so its figures line up. */
export function figure(paise) {
  return twoDecimals.format(paise / 100)
}

/** The amount in what someone typed, such as "₹1,24,000", or null if there is none. */
export function amountFrom(text) {
  const digits = text.replace(/[₹,\s]/g, '')
  return /^\d+(\.\d+)?$/.test(digits) ? digits : null
}

// Dates travel as "2026-12-25". They are split by hand because new Date('2026-12-25') means
// midnight in London, which is the wrong day in some time zones.

function dateAt(moment) {
  const pad = (number) => String(number).padStart(2, '0')
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`
}

export function today() {
  return dateAt(new Date())
}

/** When something happened, from "2026-12-25T11:42:08Z": "5:12 pm" if that was today, "24 Dec" if it was not. */
export function timeOrDay(happenedAt) {
  const moment = new Date(happenedAt)
  const date = dateAt(moment)
  return date === today()
    ? moment.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : shortDate({ date })
}

export function thisYear() {
  return new Date().getFullYear()
}

/** 1 for January to 12 for December. */
export function thisMonth() {
  return monthOf({ date: today() })
}

export function yearOf(entry) {
  return Number(entry.date.slice(0, 4))
}

/** 1 for January to 12 for December. */
export function monthOf(entry) {
  return Number(entry.date.slice(5, 7))
}

/** 1 to 31 */
export function dayOf(entry) {
  return Number(entry.date.slice(8, 10))
}

/** "25 Dec" */
export function shortDate(entry) {
  return `${dayOf(entry)} ${MONTHS[monthOf(entry) - 1].slice(0, 3)}`
}

/** "25 December 2026" */
export function fullDate(entry) {
  return `${dayOf(entry)} ${MONTHS[monthOf(entry) - 1]} ${yearOf(entry)}`
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 1 for 1 January, 359 for "2026-12-25". Counted in UTC, where every day is 24 hours long. */
export function dayOfYear(date) {
  const [year, month, day] = date.split('-').map(Number)
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY_MS + 1
}

/** 365, or 366 in a leap year. */
export function daysIn(year) {
  return dayOfYear(`${year}-12-31`)
}

/** 28 to 31. A month is given as 1 for January to 12 for December. */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** The date of a year's day: 359 in 2026 is "2026-12-25". */
export function dateOfDay(year, day) {
  return new Date(Date.UTC(year, 0, day)).toISOString().slice(0, 10)
}

/** "Friday" */
export function weekday(date) {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, day))
}
