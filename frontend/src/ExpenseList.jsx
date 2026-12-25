import { useState } from 'react'
import { applyFilters, isFiltering, NO_FILTERS } from './filters.js'
import { money, monthOf, MONTHS, total, weekdayAndDay } from './format.js'

const PAGE_SIZE = 50

export default function ExpenseList({ expenses, categories, labels, filters, onFilter, onEdit, onDelete }) {
  const filtering = isFiltering(filters)
  const matches = applyFilters(expenses, filters)

  return (
    <section className="expenses" aria-labelledby="expenses-heading">
      <div className="section-heading">
        <h2 id="expenses-heading">Expenses</h2>
        <p role="status">
          {filtering && `${matches.length} of ${expenses.length} expenses, ${money(total(matches))}`}
        </p>
      </div>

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
          {categories.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </select>
        <input
          type="search"
          aria-label="Search descriptions"
          placeholder="Search descriptions"
          value={filters.search}
          onChange={(event) => onFilter({ ...filters, search: event.target.value })}
        />
        {filtering && (
          <button type="button" className="link" onClick={() => onFilter(NO_FILTERS)}>Clear filters</button>
        )}
      </div>

      {matches.length === 0 ? (
        <p className="no-matches">No expenses match these filters.</p>
      ) : (
        // The key goes back to the first page whenever the filters change.
        <ExpenseTable key={JSON.stringify(filters)} expenses={matches} labels={labels} onEdit={onEdit} onDelete={onDelete} />
      )}
    </section>
  )
}

/** Newest first, with a subtotal for each month. */
function ExpenseTable({ expenses, labels, onEdit, onDelete }) {
  const [limit, setLimit] = useState(PAGE_SIZE)
  const byMonth = Object.groupBy(expenses, monthOf)
  const shownByMonth = Object.groupBy(expenses.slice(0, limit), monthOf)
  const hidden = expenses.length - limit

  return (
    <>
      <table className="expense-table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col" className="wide-only">Category</th>
            <th scope="col" className="amount">Amount</th>
            <th scope="col"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        {Object.keys(shownByMonth).reverse().map((month) => (
          <tbody key={month}>
            <tr className="month-row">
              <th scope="rowgroup" colSpan={2}>{MONTHS[month - 1]}</th>
              <td className="wide-only" />
              <td className="amount">{money(total(byMonth[month]))}</td>
              <td />
            </tr>
            {shownByMonth[month].map((expense) => (
              <tr key={expense.id}>
                <td className="date">{weekdayAndDay(expense)}</td>
                <td>
                  {expense.description}
                  <span className="narrow-only">{labels[expense.category]}</span>
                </td>
                <td className="wide-only">{labels[expense.category]}</td>
                <td className="amount">{money(expense.amount)}</td>
                <td className="row-actions">
                  <button type="button" className="icon-button" aria-label={`Edit ${expense.description}`} onClick={() => onEdit(expense)}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 16 .8-3.4L13.4 4a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.4 15.200Z M12 5.500l2.600 2.600" /></svg>
                  </button>
                  <button type="button" className="icon-button" aria-label={`Delete ${expense.description}`} onClick={() => onDelete(expense)}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12 M8 6V4h4v2 M5.500 6l.700 10h7.600l.700-10 M8.500 9v4.500 M11.500 9v4.500" /></svg>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {hidden > 0 && (
        <button type="button" className="button quiet show-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
          Show {Math.min(hidden, PAGE_SIZE)} more
        </button>
      )}
    </>
  )
}
