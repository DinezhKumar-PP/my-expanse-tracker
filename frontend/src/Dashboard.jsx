import { useEffect, useEffectEvent, useState } from 'react'
import * as api from './api.js'
import CategoryBars from './CategoryBars.jsx'
import DeleteExpense from './DeleteExpense.jsx'
import ExpenseForm from './ExpenseForm.jsx'
import ExpenseList from './ExpenseList.jsx'
import { NO_FILTERS } from './filters.js'
import { money, thisYear, yearOf } from './format.js'
import Modal from './Modal.jsx'
import MonthChart from './MonthChart.jsx'

const MESSAGE_MS = 5000

export default function Dashboard({ user, onLoggedOut, onSessionEnded }) {
  const [year, setYear] = useState(thisYear)
  const [reloads, setReloads] = useState(0) // add one to fetch everything again
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filters, setFilters] = useState(NO_FILTERS)
  const [dialog, setDialog] = useState(null) // { action: 'add' | 'edit' | 'delete', expense }
  const [message, setMessage] = useState('')

  const endSession = useEffectEvent(onSessionEnded)

  useEffect(() => {
    let outdated = false // the user has already moved on to another year
    Promise.all([api.categories(), api.years(), api.yearSummary(year), api.expenses(year)])
      .then(([categories, years, summary, expenses]) => {
        if (outdated) return
        setData({ categories, years, summary, expenses })
        setFailed(false)
      })
      .catch((error) => {
        if (outdated) return
        if (error.status === 401) endSession()
        else setFailed(true)
      })
    return () => { outdated = true }
  }, [year, reloads])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  const reload = () => setReloads((count) => count + 1)
  const closeDialog = () => setDialog(null)

  function handleSaved(saved) {
    if (dialog.action === 'add') {
      setFilters(NO_FILTERS) // so the new expense is not filtered out of view
      setMessage(`Added ${saved.description}, ${money(saved.amount)}`)
    } else {
      setMessage(`Saved ${saved.description}, ${money(saved.amount)}`)
    }
    closeDialog()
    setYear(yearOf(saved))
    reload()
  }

  function handleDeleted(expense) {
    setMessage(`Deleted ${expense.description}`)
    closeDialog()
    reload()
  }

  async function handleLogout() {
    try {
      await api.logout()
    } catch (error) {
      if (error.status !== 401) return setMessage('Couldn’t log out. Try again in a moment.')
    }
    onLoggedOut()
  }

  return (
    <>
      <header className="cover">
        <div className="topbar">
          <p className="brand">Expense Tracker</p>
          <p className="user-name">{user.name}</p>
          <button type="button" className="logout" onClick={handleLogout}>Log out</button>
        </div>
        <YearTabs years={data?.years ?? []} selected={year} onSelect={setYear} />
      </header>

      <main className="sheet">
        {failed && (
          <div className="banner" role="alert">
            <p>Couldn’t load your expenses. The server may be restarting.</p>
            <button type="button" className="link" onClick={reload}>Try again</button>
          </div>
        )}
        {data ? (
          <div className={data.summary.year === year ? undefined : 'stale'}>
            <YearOverview
              data={data}
              filters={filters}
              onFilter={setFilters}
              onAdd={() => setDialog({ action: 'add' })}
              onEdit={(expense) => setDialog({ action: 'edit', expense })}
              onDelete={(expense) => setDialog({ action: 'delete', expense })}
            />
          </div>
        ) : (
          !failed && <p role="status">Loading your expenses…</p>
        )}
      </main>

      {(dialog?.action === 'add' || dialog?.action === 'edit') && (
        <Modal title={dialog.action === 'add' ? 'Add an expense' : 'Edit expense'} onClose={closeDialog}>
          <ExpenseForm
            expense={dialog.expense}
            categories={data.categories}
            onSaved={handleSaved}
            onCancel={closeDialog}
            onSessionEnded={onSessionEnded}
          />
        </Modal>
      )}
      {dialog?.action === 'delete' && (
        <Modal title="Delete this expense?" onClose={closeDialog}>
          <DeleteExpense
            expense={dialog.expense}
            onDeleted={handleDeleted}
            onCancel={closeDialog}
            onSessionEnded={onSessionEnded}
          />
        </Modal>
      )}

      <p className="message" role="status">{message}</p>
    </>
  )
}

/** One tab per year, newest first. This year always has one, even before its first expense. */
function YearTabs({ years, selected, onSelect }) {
  const totals = new Map(years.map(({ year, total }) => [year, total]))
  for (const year of [thisYear(), selected]) {
    if (!totals.has(year)) totals.set(year, 0)
  }
  return (
    <nav className="year-tabs" aria-label="Years">
      {[...totals].sort(([a], [b]) => b - a).map(([year, total]) => (
        <button
          key={year}
          type="button"
          className="year-tab"
          aria-current={year === selected ? 'true' : undefined}
          onClick={() => onSelect(year)}
        >
          <strong>{year}</strong>
          <span>{money(total)}</span>
        </button>
      ))}
    </nav>
  )
}

function YearOverview({ data, filters, onFilter, onAdd, onEdit, onDelete }) {
  const { categories, summary, expenses } = data
  const labels = Object.fromEntries(categories.map(({ code, label }) => [code, label]))
  const isThisYear = summary.year === thisYear()

  return (
    <>
      <div className="headline">
        <div>
          <h1>{isThisYear ? `Spent so far in ${summary.year}` : `Spent in ${summary.year}`}</h1>
          <p className="headline-total">{money(summary.total)}</p>
          <Comparison summary={summary} isThisYear={isThisYear} />
        </div>
        <button type="button" className="button" onClick={onAdd}>Add expense</button>
      </div>

      {summary.count === 0 ? (
        <div className="empty">
          <h2>Nothing recorded for {summary.year} yet</h2>
          <p>Add your first expense to see where the year’s money goes, month by month.</p>
        </div>
      ) : (
        <>
          <div className="charts">
            <MonthChart
              year={summary.year}
              months={summary.months}
              selected={filters.month}
              onSelect={(month) => onFilter({ ...filters, month })}
            />
            <CategoryBars
              summary={summary}
              labels={labels}
              selected={filters.category}
              onSelect={(category) => onFilter({ ...filters, category })}
            />
          </div>
          <ExpenseList
            expenses={expenses}
            categories={categories}
            labels={labels}
            filters={filters}
            onFilter={onFilter}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </>
      )}
    </>
  )
}

/** The backend compares an unfinished year with the same part of the year before. */
function Comparison({ summary, isThisYear }) {
  if (summary.previousTotal === 0 || summary.count === 0) return null
  const period = isThisYear ? `at this point in ${summary.year - 1}` : `in ${summary.year - 1}`
  const difference = summary.total - summary.previousTotal
  if (difference === 0) return <p>The same as {period}</p>
  return <p>{money(Math.abs(difference))} {difference > 0 ? 'more' : 'less'} than {period}</p>
}
