export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const rupeesAndPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

/** ₹1,24,000 or ₹1,240.50: paise only when there are some. */
export function money(amount) {
  const rounded = Math.round(amount * 100) / 100
  return (Number.isInteger(rounded) ? rupees : rupeesAndPaise).format(rounded)
}

/** ₹950, ₹45K, ₹1.2L, ₹3Cr: for chart labels, where the full amount does not fit. */
export function shortMoney(amount) {
  const [size, unit] = amount >= 1e7 ? [1e7, 'Cr'] : amount >= 1e5 ? [1e5, 'L'] : amount >= 1e3 ? [1e3, 'K'] : [1, '']
  return `₹${Number((amount / size).toFixed(size === 1e3 ? 1 : 2))}${unit}`
}

export function total(expenses) {
  return expenses.reduce((sum, expense) => sum + expense.amount, 0)
}

// Dates travel as "2026-12-25". They are split by hand because new Date('2026-12-25') means
// midnight in London, which is the wrong day in some time zones.

export function today() {
  const now = new Date()
  const pad = (number) => String(number).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function thisYear() {
  return new Date().getFullYear()
}

export function yearOf(expense) {
  return Number(expense.spentOn.slice(0, 4))
}

/** 1 for January to 12 for December. */
export function monthOf(expense) {
  return Number(expense.spentOn.slice(5, 7))
}

function localDate(expense) {
  return new Date(yearOf(expense), monthOf(expense) - 1, Number(expense.spentOn.slice(8, 10)))
}

/** "Fri 25": the list is already grouped by month. */
export function weekdayAndDay(expense) {
  const date = localDate(expense)
  return `${date.toLocaleDateString('en-IN', { weekday: 'short' })} ${date.getDate()}`
}

/** "25 December 2026" */
export function fullDate(expense) {
  return `${localDate(expense).getDate()} ${MONTHS[monthOf(expense) - 1]} ${yearOf(expense)}`
}
