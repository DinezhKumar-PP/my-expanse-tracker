import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { INCOME, SAVINGS } from '../api.js'
import { lookOf } from '../categories.js'
import EntryButton from '../entry/EntryButton.jsx'
import { dayName, figure, money, MONTHS, monthOf, shortDate, today, weekday } from '../format.js'
import { sumOf } from '../insights.js'
import { ledgerFor, NO_FILTERS, titleOf } from '../ledger.js'
import { fullNameOf, timeOf } from '../period.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import DropDown from '../ui/DropDown.jsx'
import EditMenu from '../ui/EditMenu.jsx'
import Icon from '../ui/Icon.jsx'
import { DECK } from '../ui/motion.js'
import './ledger.css'

const MOST_ANIMATED_ROWS = 60 // unfolding more rows than this at once would stutter

/**
 * All entries of a month or a year, the latest day first, under the sums that they come down to. Those for which isPayment is
 * true were paid for a month, and can't be changed here. onOpening is only given where the ledger begins, because any other
 * opening balance follows from the entries before it, and onCorrect as long as there is a balance of today.
 */
export default function Ledger({
  categories, shown, labels, people, filters, onFilter, openMonths, onOpenMonths, isPayment, onOpening, onCorrect, onEdit,
  onDelete, onAdd, children,
}) {
  const { summary, entries } = shown
  const menuId = useId()
  const chosen = useRef(null) // the entry that the menu is for
  const [searches, setSearches] = useState(false) // whether a phone shows the filters, for which it has no room otherwise
  const ledger = ledgerFor(entries, summary.openingBalance, filters, labels)
  const wholeYear = !ledger.isFiltered && !summary.month
  const invested = sumOf([summary.openingInvested, summary.invested])
  const isShared = people.length > 1 // only then it says whose an entry is
  const hasBalance = !ledger.isFiltered

  // In the whole year's ledger each month folds away. The latest one starts open.
  const isOpen = (month) => !wholeYear || (openMonths[month.key] ?? month === ledger.months[0])
  const allOpen = ledger.months.every((month) => isOpen(month))
  const setOpen = (months, open) =>
    onOpenMonths({ ...openMonths, ...Object.fromEntries(months.map((month) => [month.key, open])) })
  const unfolded = linesIn(ledger.months.filter(isOpen)).length

  const hasFilters = searches || ledger.isFiltered
  function toggleFilters() {
    setSearches(!hasFilters)
    if (ledger.isFiltered) onFilter(NO_FILTERS) // they must not go on out of sight
  }

  /** What there is to know about the columns in some of the months. Figures line up when all or none of them have paise. */
  function columnsFor(months) {
    const lines = linesIn(months)
    const opening = months.includes(ledger.months.at(-1)) ? [ledger.opening] : []
    return {
      isShared,
      hasBalance,
      amount: figuresFor(lines.map(({ change }) => change)),
      balance: figuresFor([...opening, ...lines.map(({ balance }) => balance)]),
    }
  }

  /** The day and its entries, for each day of a month. */
  function rowsOf(month, columns) {
    let rows = 0
    const delay = () => (unfolded > MOST_ANIMATED_ROWS ? null : Math.min(rows++, 14) * 0.018)
    return month.days.flatMap((day) => [
      <DayRow key={day.key} day={day} columns={columns} delay={delay()} />,
      ...day.lines.map((line) => (
        <EntryRow
          key={`${line.entry.type}-${line.entry.id}`}
          line={line}
          isFirst={line === day.lines[0]}
          columns={columns}
          labels={labels}
          isPayment={isPayment(line.entry)}
          delay={delay()}
          menuId={menuId}
          onChoose={(entry) => { chosen.current = entry }}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )),
    ])
  }

  return (
    <motion.div className="ledger-view" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <Card className="ledger-card" flat aria-labelledby="ledger-heading">
        <div className="card-heading">
          <h2 id="ledger-heading"><span className="on-wide-screens">Ledger for </span>{fullNameOf(summary)}</h2>
          <span className="ledger-tools">
            {onCorrect && <button type="button" className="link" onClick={onCorrect}>Correct balance</button>}
            {entries.length > 0 && (
              <button type="button" className="icon-button" aria-label="Search and filter" aria-expanded={hasFilters} onClick={toggleFilters}>
                <Icon name={hasFilters ? 'close' : 'search'} />
              </button>
            )}
          </span>
        </div>
        <Sums ledger={ledger} closing={closingName(summary, entries)} onOpening={onOpening} />
        {!ledger.isFiltered && invested > 0 && (
          <p className="note invested-note">
            Another {money(invested)} {timeOf(summary) === 'past' ? 'was' : 'is'} in savings and investments.
          </p>
        )}

        {entries.length > 0 && (
          <div className={hasFilters ? 'filters' : 'filters put-away'}>
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Search by name or amount"
                placeholder="Search"
                value={filters.search}
                onChange={(event) => onFilter({ ...filters, search: event.target.value })}
              />
            </label>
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
            <p role="status" className="note">{ledger.isFiltered && `${ledger.count} of ${entriesOf(entries)}`}</p>
            {ledger.isFiltered && (
              <button type="button" className="link" onClick={() => onFilter(NO_FILTERS)}>
                <Icon name="close" />Clear filters
              </button>
            )}
            {wholeYear && ledger.months.length > 1 && (
              <button type="button" className="link" onClick={() => setOpen(ledger.months, !allOpen)}>
                {allOpen ? 'Close all months' : 'Open all months'}
              </button>
            )}
          </div>
        )}

        {entries.length === 0 ? (
          <div className="ledger-empty">
            <img src={lookOf(INCOME).icon} alt="" />
            <p>Nothing recorded for {fullNameOf(summary)} yet.</p>
            <button type="button" className="button warm" onClick={onAdd}><Icon name="plus" />Add the first entry</button>
          </div>
        ) : ledger.count === 0 ? (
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
                  <th scope="col" className="amount in-out">Came in (₹)</th>
                  <th scope="col" className="amount in-out">Went out (₹)</th>
                  <th scope="col" className="amount change">Amount</th>
                  {hasBalance && <th scope="col" className="amount balance">Balance (₹)</th>}
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              {ledger.months.map((month) => {
                const columns = columnsFor(wholeYear ? [month] : ledger.months)
                return (
                  <tbody key={month.key}>
                    {wholeYear && (
                      <SumRow
                        className="month-row"
                        onClick={() => setOpen([month], !isOpen(month))}
                        label={(
                          <button type="button" className="month-toggle" aria-expanded={isOpen(month)}>
                            <Icon name="chevron" />{MONTHS[monthOf({ date: month.key }) - 1]}
                          </button>
                        )}
                        word="Balance"
                        sums={month}
                        columns={columns}
                      />
                    )}
                    <AnimatePresence initial={false}>{isOpen(month) && rowsOf(month, columns)}</AnimatePresence>
                  </tbody>
                )
              })}
              {hasBalance && (
                <tfoot>
                  <SumRow label="Opening balance" sums={{ balance: ledger.opening }} columns={columnsFor(ledger.months.slice(-1))} />
                </tfoot>
              )}
            </table>
          </div>
        )}
        <EditMenu id={menuId} chosen={chosen} onEdit={onEdit} onDelete={onDelete} />
      </Card>
      {children}
    </motion.div>
  )
}

const entriesOf = ({ length }) => `${length} ${length === 1 ? 'entry' : 'entries'}`
const linesIn = (months) => months.flatMap(({ days }) => days.flatMap(({ lines }) => lines))

/** Writes amounts in paise, all of them with two decimals if any of these has some. Their sign is written in front of the ₹. */
function figuresFor(amounts) {
  const withPaise = amounts.some((paise) => paise % 100 !== 0)
  return (paise) => figure(Math.abs(paise), withPaise)
}

/** Entries can have a date that is still ahead. Then the last balance is not yet the one in hand. */
function closingName(period, entries) {
  return timeOf(period) === 'now' && !entries.some(({ date }) => date > today()) ? 'In hand' : 'Closing balance'
}

/* Amounts in rupees with their sign. A true minus is as wide as a plus. */
const signOf = (amount) => (amount < 0 ? '−' : '')
const asBalance = (amount) => signOf(amount) + money(Math.abs(amount))
const asChange = (amount) => (amount > 0 ? '+' : '') + asBalance(amount)

/** How the balance came about or, when only some of the entries are shown, what they add up to. */
function Sums({ ledger: { isFiltered, opening, cameIn, spent, invested, balance }, closing, onOpening }) {
  const moved = { name: invested < 0 ? 'From savings' : 'Invested', amount: -invested }
  const sums = isFiltered
    ? [{ name: 'Came in', amount: cameIn }, { name: 'Spent', amount: -spent }, moved].filter(({ amount }) => amount !== 0)
    : [{ name: 'Came in', amount: cameIn }, { name: 'Spent', amount: -spent }, ...(invested === 0 ? [] : [moved])]
  return (
    <dl className={isFiltered ? 'sums' : 'sums whole'}>
      {!isFiltered && (
        <div>
          <dt>Opening balance</dt>
          <dd style={{ '--letters': asBalance(opening / 100).length + (onOpening ? 2 : 0) }}>
            <Counter value={opening / 100} format={asBalance} />
            {onOpening && (
              <button type="button" className="set-opening" aria-label="Change the opening balance" onClick={onOpening}>
                <Icon name="pencil" />
              </button>
            )}
          </dd>
        </div>
      )}
      {sums.map(({ name, amount }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className={amount > 0 ? 'came-in' : undefined} style={{ '--letters': asChange(amount / 100).length }}>
            <Counter value={amount / 100} format={asChange} />
          </dd>
        </div>
      ))}
      {!isFiltered && (
        <div className="closing">
          <dt>{closing}</dt>
          <dd style={{ '--letters': asBalance(balance / 100).length }}><Counter value={balance / 100} format={asBalance} /></dd>
        </div>
      )}
    </dl>
  )
}

/* A phone has no room for all the columns. There, each day has a heading with the balance at its end, an entry has one amount
   with its sign, its category and person stand below what it is called, and three dots open a menu (see ledger.css). */

/** How high and how visible a row is follows --row, from 0 (folded away) to 1. */
function FoldingRow({ delay, ...row }) {
  return (
    <motion.tr
      initial={{ '--row': 0, x: 26 }}
      animate={{ '--row': 1, x: 0 }}
      exit={{ '--row': 0, x: -26, transition: { duration: delay === null ? 0 : 0.2 } }}
      transition={delay === null ? { duration: 0 } : { duration: 0.28, delay, ease: [0.2, 0.7, 0.2, 1] }}
      {...row}
    />
  )
}

function DayRow({ day: { key: date, balance }, columns, delay }) {
  return (
    <FoldingRow className="day-row" delay={delay}>
      <th scope="rowgroup" colSpan={3}>
        <span className="day-line">
          <span>{dayName(date)}{date > today() && <span className="to-come"> · still to come</span>}</span>
          {columns.hasBalance && <span className="day-balance">Balance <strong>{signOf(balance)}₹{columns.balance(balance)}</strong></span>}
        </span>
      </th>
    </FoldingRow>
  )
}

function EntryRow({
  line: { entry, change, balance }, isFirst, columns, labels, isPayment, delay, menuId, onChoose, onEdit, onDelete,
}) {
  const title = titleOf(entry, labels)
  const comesIn = change > 0
  const amount = columns.amount(change)
  return (
    <FoldingRow className={isFirst ? 'entry-row first' : 'entry-row'} delay={delay}>
      <td className="date">
        <span className={isFirst ? undefined : 'visually-hidden'}>
          {shortDate(entry)} <span className="weekday">{entry.date > today() ? 'to come' : weekday(entry.date).slice(0, 3)}</span>
        </span>
      </td>
      <td className="particulars">
        <span className="particulars-line">
          <img src={lookOf(entry.category).icon} alt="" />
          <span>
            {title}{isPayment && <span className="comes-back" role="img" aria-label="Every month"><Icon name="repeat" /></span>}
            <span className="below">
              {entry.description && <span>{labels[entry.category]}</span>}
              {columns.isShared && <span>{entry.by}</span>}
            </span>
          </span>
        </span>
      </td>
      <td className="category-name">{labels[entry.category]}</td>
      {columns.isShared && <td className="by"><span>{entry.by}</span></td>}
      <td className="amount in-out came-in">{comesIn && amount}</td>
      <td className="amount in-out">{!comesIn && amount}</td>
      <td className={comesIn ? 'amount change came-in' : 'amount change'}>{comesIn ? '+' : '−'}₹{amount}</td>
      {columns.hasBalance && <td className="amount balance">{signOf(balance)}{columns.balance(balance)}</td>}
      <td className="row-actions">
        <button type="button" className="icon-button" aria-label={`${isPayment ? 'Open' : 'Edit'} ${title}`} onClick={() => onEdit(entry)}>
          <Icon name={isPayment ? 'check' : 'pencil'} />
        </button>
        {!isPayment && (
          <button type="button" className="icon-button" aria-label={`Delete ${title}`} onClick={() => onDelete(entry)}>
            <Icon name="trash" />
          </button>
        )}
        <EntryButton entry={entry} title={title} isPayment={isPayment} menuId={menuId} onChoose={onChoose} onEdit={onEdit} />
      </td>
    </FoldingRow>
  )
}

/** A row that is not an entry: a month with its sums and the balance at its end, or the balance that the ledger opens with. */
function SumRow({ label, word, sums: { cameIn = 0, wentOut = 0, balance }, columns, ...row }) {
  return (
    <tr {...row}>
      <td className="date" />
      <th scope="row">
        {label}
        {(cameIn > 0 || wentOut > 0) && (
          <span className="below month-sums">
            {cameIn > 0 && <span className="came-in">+₹{columns.amount(cameIn)}</span>} {wentOut > 0 && <span>−₹{columns.amount(wentOut)}</span>}
          </span>
        )}
      </th>
      <td className="category-name" />
      {columns.isShared && <td className="by" />}
      <td className="amount in-out came-in">{cameIn > 0 && columns.amount(cameIn)}</td>
      <td className="amount in-out">{wentOut > 0 && columns.amount(wentOut)}</td>
      <td className="amount change"><span className="day-balance">{word} <strong>{signOf(balance)}₹{columns.balance(balance)}</strong></span></td>
      <td className="amount balance">{signOf(balance)}{columns.balance(balance)}</td>
      <td />
    </tr>
  )
}
