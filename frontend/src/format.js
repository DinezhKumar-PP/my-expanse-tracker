import { addDays } from './calendar.js'

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const rupeesAndPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const noDecimals = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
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

/** 1,24,000 or 1,24,000.00 from an amount in paise. Figures below each other only line up if all or none have decimals. */
export function figure(paise, withPaise) {
  return (withPaise ? twoDecimals : noDecimals).format(paise / 100)
}

/** "-₹400" for what is less than nothing. */
export const signed = (amount) => (amount < 0 ? `-${money(-amount)}` : money(amount))

/** The amount in what someone typed, such as "₹1,24,000", or null if there is none. */
export function amountFrom(text) {
  const digits = text.replace(/[₹,\s]/g, '')
  return /^\d+(\.\d+)?$/.test(digits) ? digits : null
}

/** Large amounts are typed as a number and one of these: 5 and lakhs for ₹5,00,000. */
export const UNITS = [
  { value: 'thousands', label: 'Thousands', size: 1e3 },
  { value: 'lakhs', label: 'Lakhs', size: 1e5 },
  { value: 'crores', label: 'Crores', size: 1e7 },
]

/** What a box for numbers keeps of what is typed into it: the digits, up to a dozen of them, and one point. */
export function numberIn(text) {
  const [whole, ...decimals] = text.replace(/[^\d.]/g, '').split('.')
  return (decimals.length > 0 ? `${whole}.${decimals.join('')}` : whole).slice(0, 12)
}

/** 350000 for { number: '3.5', unit: 'lakhs' }, or null as long as there is no number. */
export function amountIn({ number, unit }) {
  const { size } = UNITS.find(({ value }) => value === unit)
  const typed = Number.parseFloat(number)
  return Number.isNaN(typed) ? null : Math.round(typed * size * 100) / 100
}

/** { number: '3.5', unit: 'lakhs' } for 350000 */
export function inUnits(amount) {
  const { value, size } = UNITS.findLast((unit) => amount >= unit.size) ?? UNITS[0]
  return { number: String(Number((amount / size).toFixed(9))), unit: value }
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
  return isFromToday(happenedAt) ? timeAt(moment) : shortDate({ date: dateAt(moment) })
}

export const isFromToday = (happenedAt) => dateAt(new Date(happenedAt)) === today()

/** { day: '25 Dec 2026', time: '5:12 pm' } from "2026-12-25T11:42:08Z". Only the year may go to another line. */
export function dayAndTime(happenedAt) {
  const moment = new Date(happenedAt)
  const date = dateAt(moment)
  return { day: `${shortDate({ date }).replace(' ', '\u00a0')} ${yearOf({ date })}`, time: timeAt(moment) }
}

const timeAt = (moment) => moment.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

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

/** "Today, 27 Dec", "Yesterday, 26 Dec" or "Fri, 25 Dec" */
export function dayName(date) {
  const near = { [addDays(today(), -1)]: 'Yesterday', [today()]: 'Today', [addDays(today(), 1)]: 'Tomorrow' }
  return `${near[date] ?? weekday(date).slice(0, 3)}, ${shortDate({ date })}`
}
