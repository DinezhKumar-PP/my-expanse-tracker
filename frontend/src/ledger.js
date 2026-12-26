import { monthOf } from './format.js'

export const NO_FILTERS = { category: null, search: '', by: null }

const toPaise = (rupees) => Math.round(rupees * 100)

/** What an entry is called: by its description, or by its category if it has none. */
export const titleOf = (entry, labels) => entry.description || labels[entry.category]

/**
 * Writes entries, oldest first, into a ledger with one page per month and the balance after each line.
 * Income is credit and raises the balance; an expense is debit and lowers it, so a balance below zero
 * means more went out than came in. The balance is cash: what is put into savings or investments leaves it, and what
 * is taken out of there comes back. Everything is in paise, which keeps the sums exact.
 */
function writeLedger(entries, opening) {
  const ledger = { opening, pages: [], debit: 0, credit: 0, balance: opening }
  for (const entry of entries) {
    const key = entry.date.slice(0, 7) // "2026-12"
    if (ledger.pages.at(-1)?.key !== key) {
      ledger.pages.push({ key, month: monthOf(entry), lines: [], debit: 0, credit: 0 })
    }
    const page = ledger.pages.at(-1)
    const side = entry.type === 'income' || entry.type === 'withdrawal' ? 'credit' : 'debit'
    const paise = toPaise(entry.amount)
    page[side] += paise
    ledger[side] += paise
    ledger.balance += side === 'credit' ? paise : -paise
    page.balance = ledger.balance
    page.lines.push({ entry, side, paise, balance: ledger.balance })
  }
  return ledger
}

/**
 * The ledger of a year or a month, or only the entries in it that match a search, a category or a person. The labels name
 * the categories.
 */
export function ledgerFor(entries, openingBalance, { category, search, by }, labels) {
  const text = search.trim().toLowerCase()
  if (!category && !text && !by) return { isFiltered: false, ...writeLedger(entries, toPaise(openingBalance)) }

  // With other entries left out there is no true balance, so this adds up only what is shown.
  const matches = entries.filter((entry) =>
    (!category || entry.category === category) && (!by || entry.by === by) && titleOf(entry, labels).toLowerCase().includes(text))
  return { isFiltered: true, ...writeLedger(matches, 0) }
}
