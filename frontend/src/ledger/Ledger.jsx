import { AnimatePresence, motion } from 'motion/react'
import { INCOME, SAVINGS } from '../api.js'
import { lookOf } from '../categories.js'
import { figure, money, MONTHS, shortDate } from '../format.js'
import { ledgerFor, NO_FILTERS } from '../ledger.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import { DECK } from '../ui/motion.js'
import './ledger.css'

/** What the first row, the last row and the balance column are called. */
const WORDS = {
  year: { opening: 'Opening balance', closing: 'Closing balance', balance: 'Balance' },
  month: { opening: 'Brought forward', closing: 'Carried forward', balance: 'Balance' },
  matches: { closing: 'Total', balance: 'Running total' },
}

const MOST_ANIMATED_ROWS = 60 // unfolding more rows than this at once would stutter

export default function Ledger({ data, labels, filters, onFilter, openMonths, onOpenMonths, onEdit, onDelete, onAdd }) {
  const { categories, summary, entries } = data
  const ledger = ledgerFor(entries, summary.openingBalance, filters)
  const words = WORDS[ledger.kind]
  const wholeYear = ledger.kind === 'year'
  const shown = ledger.pages.reduce((count, page) => count + page.lines.length, 0)
  const invested = summary.openingInvested + summary.invested

  // In the whole year's ledger each month folds away. The latest one starts open.
  const isOpen = (page) => !wholeYear || (openMonths[page.key] ?? page === ledger.pages.at(-1))
  const allOpen = ledger.pages.every((page) => isOpen(page))
  const setOpen = (pages, open) =>
    onOpenMonths({ ...openMonths, ...Object.fromEntries(pages.map((page) => [page.key, open])) })
  const unfolded = ledger.pages.reduce((count, page) => count + (isOpen(page) ? page.lines.length : 0), 0)

  return (
    <motion.div className="ledger-view" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <Card className="ledger-card" flat aria-labelledby="ledger-heading">
        <div className="card-heading">
          <h2 id="ledger-heading">Ledger for {filters.month && `${MONTHS[filters.month - 1]} `}{summary.year}</h2>
          <p role="status" className="note">{!wholeYear && `${shown} of ${entries.length} entries`}</p>
          {wholeYear && entries.length > 0 && (
            <button type="button" className="link" onClick={() => setOpen(ledger.pages, !allOpen)}>
              {allOpen ? 'Close all months' : 'Open all months'}
            </button>
          )}
        </div>
        {wholeYear && invested > 0 && (
          <p className="note cash-note">This is your cash. Another {money(invested)} is in savings and investments.</p>
        )}

        {entries.length > 0 && (
          <div className="filters">
            <select
              aria-label="Month"
              value={filters.month ?? ''}
              onChange={(event) => onFilter({ ...filters, month: Number(event.target.value) || null })}
            >
              <option value="">All months</option>
              {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
            <select
              aria-label="Category"
              value={filters.category ?? ''}
              onChange={(event) => onFilter({ ...filters, category: event.target.value || null })}
            >
              <option value="">All categories</option>
              {[INCOME, ...categories.map(({ code }) => code), SAVINGS].map((code) => (
                <option key={code} value={code} style={{ '--icon': `url(${lookOf(code).icon})` }}>{labels[code]}</option>
              ))}
            </select>
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Search particulars"
                placeholder="Search particulars"
                value={filters.search}
                onChange={(event) => onFilter({ ...filters, search: event.target.value })}
              />
            </label>
            <AnimatePresence>
              {!wholeYear && (
                <motion.button
                  type="button"
                  className="button"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  onClick={() => onFilter(NO_FILTERS)}
                >
                  <Icon name="close" />Clear filters
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}

        {entries.length === 0 ? (
          <div className="ledger-empty">
            <img src={lookOf(INCOME).icon} alt="" />
            <p>Nothing recorded for {summary.year} yet.</p>
            <button type="button" className="button warm" onClick={onAdd}><Icon name="plus" />Add the first entry</button>
          </div>
        ) : shown === 0 && !wholeYear ? (
          <p className="nothing">No entries match these filters.</p>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Ledger entries">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col" className="date">Date</th>
                  <th scope="col">Particulars</th>
                  <th scope="col" className="category-name">Category</th>
                  <th scope="col" className="amount debit-credit">Debit (₹)</th>
                  <th scope="col" className="amount debit-credit">Credit (₹)</th>
                  <th scope="col" className="amount balance-column">
                    <span className="amount-above">Amount (₹)</span>
                    <span className="balance">{words.balance} (₹)</span>
                  </th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              {words.opening && (
                <tbody><SumRow label={words.opening} sums={{ balance: ledger.opening }} /></tbody>
              )}
              {ledger.pages.map((page) => (
                <tbody key={page.key}>
                  {wholeYear && (
                    <SumRow
                      className="month-row"
                      onClick={() => setOpen([page], !isOpen(page))}
                      label={(
                        <button type="button" className="month-toggle" aria-expanded={isOpen(page)}>
                          <Icon name="chevron" />{MONTHS[page.month - 1]}
                        </button>
                      )}
                      sums={isOpen(page) ? undefined : page}
                    />
                  )}
                  <AnimatePresence initial={false}>
                    {isOpen(page) && page.lines.map((line, index) => (
                      <EntryRow
                        key={`${line.entry.type}-${line.entry.id}`}
                        line={line}
                        labels={labels}
                        delay={unfolded > MOST_ANIMATED_ROWS ? null : Math.min(index, 14) * 0.018}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    ))}
                  </AnimatePresence>
                  {wholeYear && isOpen(page) && (
                    <SumRow className="month-total" label={`${MONTHS[page.month - 1]} total`} sums={page} />
                  )}
                </tbody>
              ))}
              {shown > 0 && (
                <tfoot><SumRow label={words.closing} sums={ledger} /></tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </motion.div>
  )
}

/* On narrow screens the date, category, debit and credit columns are hidden, and what they
   say moves into the two columns that are left (see ledger.css). */

/** How high and how visible a row is follows --row, from 0 (folded away) to 1. */
function EntryRow({ line: { entry, side, paise, balance }, labels, delay, onEdit, onDelete }) {
  const folding = delay === null ? { duration: 0 } : { duration: 0.28, delay, ease: [0.2, 0.7, 0.2, 1] }
  return (
    <motion.tr
      className="entry-row"
      initial={{ '--row': 0, x: 26 }}
      animate={{ '--row': 1, x: 0 }}
      exit={{ '--row': 0, x: -26, transition: { duration: delay === null ? 0 : 0.2 } }}
      transition={folding}
    >
      <td className="date">{shortDate(entry)}</td>
      <td className="particulars">
        <span className="particulars-line">
          <img src={lookOf(entry.category).icon} alt="" />
          <span>
            {entry.description}
            <span className="below"><span className="date-below">{shortDate(entry)}</span>{labels[entry.category]}</span>
          </span>
        </span>
      </td>
      <td className="category-name">{labels[entry.category]}</td>
      <td className="amount debit-credit">{side === 'debit' && figure(paise)}</td>
      <td className="amount debit-credit came-in">{side === 'credit' && figure(paise)}</td>
      <td className="amount balance-column">
        <span className={side === 'credit' ? 'amount-above came-in' : 'amount-above'}><DrCr paise={side === 'credit' ? paise : -paise} /></span>
        <span className="balance"><DrCr paise={balance} /></span>
      </td>
      <td className="row-actions">
        <button type="button" className="icon-button" aria-label={`Edit ${entry.description}`} onClick={() => onEdit(entry)}>
          <Icon name="pencil" />
        </button>
        <button type="button" className="icon-button" aria-label={`Delete ${entry.description}`} onClick={() => onDelete(entry)}>
          <Icon name="trash" />
        </button>
      </td>
    </motion.tr>
  )
}

/** A row that is not an entry: an opening or closing balance, or a month and its totals. */
function SumRow({ label, sums: { debit, credit, balance } = {}, ...row }) {
  return (
    <tr {...row}>
      <td className="date" />
      <th scope="row">
        {label}
        {(debit > 0 || credit > 0) && (
          <span className="totals-below">
            {debit > 0 && <span>Dr {figure(debit)}</span>} {credit > 0 && <span>Cr {figure(credit)}</span>}
          </span>
        )}
      </th>
      <td className="category-name" />
      <td className="amount debit-credit">{debit > 0 && figure(debit)}</td>
      <td className="amount debit-credit">{credit > 0 && figure(credit)}</td>
      <td className="amount balance-column">{balance !== undefined && <DrCr paise={balance} />}</td>
      <td />
    </tr>
  )
}

/** 1,240.5 Cr for money left over, 1,240.5 Dr when more went out than came in. */
function DrCr({ paise }) {
  return <>{figure(Math.abs(paise))} <span className="dr-cr">{paise > 0 ? 'Cr' : paise < 0 ? 'Dr' : ''}</span></>
}
