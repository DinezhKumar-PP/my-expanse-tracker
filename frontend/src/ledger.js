import { monthOf } from './format.js'

export const NO_FILTERS = { month: null, category: null, search: '' }

const toPaise = (rupees) => Math.round(rupees * 100)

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

/** The whole year's ledger, one month's page of it, or only the entries that match a category or search. */
export function ledgerFor(entries, openingBalance, { month, category, search }) {
  const text = search.trim().toLowerCase()
  const opening = toPaise(openingBalance)

  if (category || text) {
    // With other entries left out there is no true balance, so this adds up only what is shown.
    const matches = entries.filter((entry) =>
      (!month || monthOf(entry) === month)
      && (!category || entry.category === category)
      && entry.description.toLowerCase().includes(text))
    return { kind: 'matches', ...writeLedger(matches, 0) }
  }
  if (month) {
    const before = writeLedger(entries.filter((entry) => monthOf(entry) < month), opening)
    return { kind: 'month', ...writeLedger(entries.filter((entry) => monthOf(entry) === month), before.balance) }
  }
  return { kind: 'year', ...writeLedger(entries, opening) }
}
