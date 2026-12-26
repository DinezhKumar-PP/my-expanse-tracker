import { AnimatePresence, motion } from 'motion/react'
import { INCOME, SAVINGS } from '../api.js'
import { lookOf } from '../categories.js'
import { figure, money, MONTHS, shortDate } from '../format.js'
import { sumOf } from '../insights.js'
import { ledgerFor, NO_FILTERS, titleOf } from '../ledger.js'
import { fullNameOf, timeOf } from '../period.js'
import Card from '../ui/Card.jsx'
import DropDown from '../ui/DropDown.jsx'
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

/** All entries of a month or a year. Those for which isPayment is true were paid for a month, and can't be changed here. */
export default function Ledger({
  categories, shown, labels, people, filters, onFilter, openMonths, onOpenMonths, isPayment, onEdit, onDelete, onAdd, children,
}) {
  const { summary, entries } = shown
  const isShared = people.length > 1 // only then it says whose an entry is
  const ledger = ledgerFor(entries, summary.openingBalance, filters, labels)
  const wholeYear = !ledger.isFiltered && !summary.month
  const words = WORDS[ledger.isFiltered ? 'matches' : wholeYear ? 'year' : 'month']
  const written = ledger.pages.reduce((count, page) => count + page.lines.length, 0)
  const invested = sumOf([summary.openingInvested, summary.invested])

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
          <h2 id="ledger-heading">Ledger for {fullNameOf(summary)}</h2>
          <p role="status" className="note">
            {ledger.isFiltered ? `${written} of ${entriesOf(entries)}` : !wholeYear && entries.length > 0 && entriesOf(entries)}
          </p>
          {wholeYear && entries.length > 0 && (
            <button type="button" className="link" onClick={() => setOpen(ledger.pages, !allOpen)}>
              {allOpen ? 'Close all months' : 'Open all months'}
            </button>
          )}
        </div>
        {!ledger.isFiltered && invested > 0 && (
          <p className="note cash-note">
            This is your cash. Another {money(invested)} {timeOf(summary) === 'past' ? 'was' : 'is'} in savings and investments.
          </p>
        )}

        {entries.length > 0 && (
          <div className="filters">
            <DropDown
              label="Category"
              options={[
                { value: '', label: 'All categories' },
                ...[INCOME, ...categories.map(({ code }) => code), SAVINGS]
                  .map((code) => ({ value: code, label: labels[code], icon: lookOf(code).icon })),
              ]}
              value={filters.category ?? ''}
              onChoose={(code) => onFilter({ ...filters, category: code || null })}
            />
            {isShared && (
              <DropDown
                label="Person"
                options={[{ value: '', label: 'Everyone' }, ...people.map((name) => ({ value: name, label: name }))]}
                value={filters.by ?? ''}
                onChoose={(name) => onFilter({ ...filters, by: name || null })}
              />
            )}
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
              {ledger.isFiltered && (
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
            <p>Nothing recorded for {fullNameOf(summary)} yet.</p>
            <button type="button" className="button warm" onClick={onAdd}><Icon name="plus" />Add the first entry</button>
          </div>
        ) : written === 0 ? (
          <p className="nothing">No entries match these filters.</p>
        ) : (
          <div className="ledger-scroll" tabIndex={0} role="region" aria-label="Ledger entries">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col" className="date">Date</th>
                  <th scope="col">Particulars</th>
                  <th scope="col" className="category-name">Category</th>
                  {isShared && <th scope="col" className="by">By</th>}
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
                <tbody><SumRow label={words.opening} sums={{ balance: ledger.opening }} isShared={isShared} /></tbody>
              )}
              {ledger.pages.map((page) => (
                <tbody key={page.key}>
                  {wholeYear && (
                    <SumRow
                      isShared={isShared}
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
                        isShared={isShared}
                        isPayment={isPayment(line.entry)}
                        delay={unfolded > MOST_ANIMATED_ROWS ? null : Math.min(index, 14) * 0.018}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    ))}
                  </AnimatePresence>
                  {wholeYear && isOpen(page) && (
                    <SumRow className="month-total" label={`${MONTHS[page.month - 1]} total`} sums={page} isShared={isShared} />
                  )}
                </tbody>
              ))}
              <tfoot><SumRow label={words.closing} sums={ledger} isShared={isShared} /></tfoot>
            </table>
          </div>
        )}
      </Card>
      {children}
    </motion.div>
  )
}

const entriesOf = ({ length }) => `${length} ${length === 1 ? 'entry' : 'entries'}`

/* On narrow screens the date, category, person, debit and credit columns are hidden, and what they
   say moves into the two columns that are left (see ledger.css). */

/** How high and how visible a row is follows --row, from 0 (folded away) to 1. */
function EntryRow({ line: { entry, side, paise, balance }, labels, isShared, isPayment, delay, onEdit, onDelete }) {
  const title = titleOf(entry, labels)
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
            {title}{isPayment && <span className="comes-back" role="img" aria-label="Every month"><Icon name="repeat" /></span>}
            <span className="below">
              <span className="date-below">{shortDate(entry)}</span>
              {entry.description && <span>{labels[entry.category]}</span>}
              {isShared && <span>{entry.by}</span>}
            </span>
          </span>
        </span>
      </td>
      <td className="category-name">{labels[entry.category]}</td>
      {isShared && <td className="by"><span>{entry.by}</span></td>}
      <td className="amount debit-credit">{side === 'debit' && figure(paise)}</td>
      <td className="amount debit-credit came-in">{side === 'credit' && figure(paise)}</td>
      <td className="amount balance-column">
        <span className={side === 'credit' ? 'amount-above came-in' : 'amount-above'}><DrCr paise={side === 'credit' ? paise : -paise} /></span>
        <span className="balance"><DrCr paise={balance} /></span>
      </td>
      <td className="row-actions">
        <button type="button" className="icon-button" aria-label={`${isPayment ? 'Open' : 'Edit'} ${title}`} onClick={() => onEdit(entry)}>
          <Icon name={isPayment ? 'check' : 'pencil'} />
        </button>
        {!isPayment && (
          <button type="button" className="icon-button" aria-label={`Delete ${title}`} onClick={() => onDelete(entry)}>
            <Icon name="trash" />
          </button>
        )}
      </td>
    </motion.tr>
  )
}

/** A row that is not an entry: an opening or closing balance, or a month and its totals. */
function SumRow({ label, sums: { debit, credit, balance } = {}, isShared, ...row }) {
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
      {isShared && <td className="by" />}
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
