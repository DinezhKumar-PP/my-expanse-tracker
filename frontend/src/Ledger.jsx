import { INCOME } from './api.js'
import { figure, MONTHS, shortDate } from './format.js'
import { ledgerFor, NO_FILTERS } from './ledger.js'

/** What the first row, the last row and the balance column are called. */
const WORDS = {
  year: { opening: 'Opening balance', closing: 'Closing balance', balance: 'Balance' },
  month: { opening: 'Brought forward', closing: 'Carried forward', balance: 'Balance' },
  matches: { closing: 'Total', balance: 'Running total' },
}

export default function Ledger({ data, labels, filters, onFilter, openMonths, onOpenMonths, onEdit, onDelete }) {
  const { categories, summary, entries } = data
  const ledger = ledgerFor(entries, summary.openingBalance, filters)
  const words = WORDS[ledger.kind]
  const wholeYear = ledger.kind === 'year'
  const shown = ledger.pages.reduce((count, page) => count + page.lines.length, 0)

  // In the whole year's ledger each month folds away. The latest one starts open.
  const isOpen = (page) => !wholeYear || (openMonths[page.key] ?? page === ledger.pages.at(-1))
  const allOpen = ledger.pages.every((page) => isOpen(page))
  const setOpen = (pages, open) =>
    onOpenMonths({ ...openMonths, ...Object.fromEntries(pages.map((page) => [page.key, open])) })

  return (
    <section className="ledger-section" aria-labelledby="ledger-heading">
      <div className="section-heading">
        <h2 id="ledger-heading">Ledger for {filters.month && `${MONTHS[filters.month - 1]} `}{summary.year}</h2>
        <p role="status">{!wholeYear && `${shown} of ${entries.length} entries`}</p>
        {wholeYear && entries.length > 0 && (
          <button type="button" className="link" onClick={() => setOpen(ledger.pages, !allOpen)}>
            {allOpen ? 'Close all months' : 'Open all months'}
          </button>
        )}
      </div>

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
            <option value={INCOME}>{labels[INCOME]}</option>
            {categories.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          </select>
          <input
            type="search"
            aria-label="Search particulars"
            placeholder="Search particulars"
            value={filters.search}
            onChange={(event) => onFilter({ ...filters, search: event.target.value })}
          />
          {!wholeYear && (
            <button type="button" className="link" onClick={() => onFilter(NO_FILTERS)}>Clear filters</button>
          )}
        </div>
      )}

      {shown === 0 && !wholeYear ? (
        <p className="nothing">No entries match these filters.</p>
      ) : (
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
                  label={<button type="button" className="month-toggle" aria-expanded={isOpen(page)}>{MONTHS[page.month - 1]}</button>}
                  sums={isOpen(page) ? undefined : page}
                />
              )}
              {isOpen(page) && page.lines.map((line) => (
                <EntryRow key={`${line.entry.type}-${line.entry.id}`} line={line} labels={labels} onEdit={onEdit} onDelete={onDelete} />
              ))}
              {wholeYear && isOpen(page) && (
                <SumRow className="month-total" label={`${MONTHS[page.month - 1]} total`} sums={page} />
              )}
            </tbody>
          ))}
          {shown > 0 && (
            <tfoot><SumRow label={words.closing} sums={ledger} /></tfoot>
          )}
        </table>
      )}
      {entries.length === 0 && (
        <p className="nothing">Nothing recorded for {summary.year} yet. Add income or an expense to start this ledger.</p>
      )}
    </section>
  )
}

/* On narrow screens the date, category, debit and credit columns are hidden, and what they
   say moves into the two columns that are left (see "The ledger" in styles.css). */

function EntryRow({ line: { entry, side, paise, balance }, labels, onEdit, onDelete }) {
  return (
    <tr className="entry-row">
      <td className="date">{shortDate(entry)}</td>
      <td className="particulars">
        {entry.description}
        <span className="below"><span className="date-below">{shortDate(entry)}</span>{labels[entry.category]}</span>
      </td>
      <td className="category-name">{labels[entry.category]}</td>
      <td className="amount debit-credit">{side === 'debit' && figure(paise)}</td>
      <td className="amount debit-credit">{side === 'credit' && figure(paise)}</td>
      <td className="amount balance-column">
        <span className="amount-above"><DrCr paise={side === 'credit' ? paise : -paise} /></span>
        <span className="balance"><DrCr paise={balance} /></span>
      </td>
      <td className="row-actions">
        <button type="button" className="icon-button" aria-label={`Edit ${entry.description}`} onClick={() => onEdit(entry)}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 16 .8-3.4L13.4 4a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.4 15.200Z M12 5.500l2.600 2.600" /></svg>
        </button>
        <button type="button" className="icon-button" aria-label={`Delete ${entry.description}`} onClick={() => onDelete(entry)}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12 M8 6V4h4v2 M5.500 6l.700 10h7.600l.700-10 M8.500 9v4.500 M11.500 9v4.500" /></svg>
        </button>
      </td>
    </tr>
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

/** 1,240.50 Cr for money left over, 1,240.50 Dr when more went out than came in. */
function DrCr({ paise }) {
  return <>{figure(Math.abs(paise))} <span className="dr-cr">{paise > 0 ? 'Cr' : paise < 0 ? 'Dr' : ''}</span></>
}
