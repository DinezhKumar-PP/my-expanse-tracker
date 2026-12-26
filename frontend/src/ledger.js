import { amountFrom } from './format.js'

export const NO_FILTERS = { category: null, search: '', by: null }

const toPaise = (rupees) => Math.round(rupees * 100)

/** What an entry is called: by its description, or by its category if it has none. */
export const titleOf = (entry, labels) => entry.description || labels[entry.category]

const comesIn = ({ type }) => type === 'income' || type === 'withdrawal'

/** The group with this key at the front of a list, where a new one is put if there is none yet. */
function groupAt(groups, key, empty) {
  if (groups[0]?.key !== key) groups.unshift({ key, ...empty })
  return groups[0]
}

/**
 * Writes entries, which come oldest first, into a ledger that has the newest on top: its months, in each month the days, and
 * in each day the lines. Every line has what it changed and the balance after it. The balance is cash: income raises it and an
 * expense lowers it, what is put into savings or investments leaves it, and what is taken out of there comes back. Below zero
 * more went out than there was. Everything is in paise, which keeps the sums exact.
 */
function writeLedger(entries, opening) {
  const sums = { income: 0, expense: 0, investment: 0, withdrawal: 0 }
  const months = []
  let balance = opening
  for (const entry of entries) {
    const paise = toPaise(entry.amount)
    const change = comesIn(entry) ? paise : -paise
    balance += change
    sums[entry.type] += paise

    const month = groupAt(months, entry.date.slice(0, 7), { cameIn: 0, wentOut: 0, days: [] })
    month[comesIn(entry) ? 'cameIn' : 'wentOut'] += paise
    const day = groupAt(month.days, entry.date, { lines: [] })
    day.lines.unshift({ entry, change, balance })
    day.balance = balance
    month.balance = balance
  }
  return {
    opening, balance, months, count: entries.length, cameIn: sums.income, spent: sums.expense, invested: sums.investment - sums.withdrawal,
  }
}

/** Whether a word is in what an entry is called or in its category, or a number is how its amount begins. */
function isAbout(entry, text, labels) {
  const number = amountFrom(text.replace(/\.$/, ''))
  return [titleOf(entry, labels), labels[entry.category] ?? ''].some((words) => words.toLowerCase().includes(text))
    || (number !== null && entry.amount.toFixed(2).startsWith(number))
}

/**
 * The ledger of a year or a month, or only the entries in it that match a search, a category or a person. The labels name
 * the categories.
 */
export function ledgerFor(entries, openingBalance, { category, search, by }, labels) {
  const text = search.trim().toLowerCase()
  if (!category && !text && !by) return { isFiltered: false, ...writeLedger(entries, toPaise(openingBalance)) }

  // With other entries left out there is no true balance, so this only adds up what is shown.
  const matches = entries.filter((entry) =>
    (!category || entry.category === category) && (!by || entry.by === by) && isAbout(entry, text, labels))
  return { isFiltered: true, ...writeLedger(matches, 0) }
}
