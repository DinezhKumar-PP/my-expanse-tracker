import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import * as api from './api.js'
import { useBrokers } from './brokers.js'
import DeleteEntry from './entry/DeleteEntry.jsx'
import EntryForm from './entry/EntryForm.jsx'
import { money, monthOf, thisYear, today, yearOf } from './format.js'
import Header from './Header.jsx'
import { pastYears, sumOf, sunHeight, yearFlow } from './insights.js'
import { ledgerFor, NO_FILTERS } from './ledger.js'
import Ledger from './ledger/Ledger.jsx'
import { useNewDay } from './newDay.js'
import Options from './options/Options.jsx'
import Overview from './overview/Overview.jsx'
import Past from './past/Past.jsx'
import { moveSun, touchWater } from './scene/sky.js'
import Spending from './spending/Spending.jsx'
import { throwCoins } from './ui/coins.js'
import Modal from './ui/Modal.jsx'
import Toast from './ui/Toast.jsx'
import { openView, useView } from './views.js'

const DIALOG_TITLES = {
  add: () => 'Add an entry',
  edit: (type) => `Edit ${type}`,
  delete: (type) => `Delete this ${type}?`,
}

/** For visitors, who only get to look at the demo account. */
const WELCOME_TO_THE_DEMO = { text: 'This is a demo. Look around, nothing here can be changed.', icon: 'search' }

export default function Dashboard({ user, onLoggedOut, onSessionEnded }) {
  const view = useView()
  const [viewBefore, setViewBefore] = useState(view)
  const [year, setYear] = useState(thisYear)
  const [reloads, setReloads] = useState(0) // add one to fetch everything again
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [pickedMonth, setPickedMonth] = useState(null) // the month on the dial, null for the latest one
  const [category, setCategory] = useState(null) // the category that is open in the spending view
  const [filters, setFilters] = useState(NO_FILTERS)
  const [openMonths, setOpenMonths] = useState({}) // the ledger's months that were opened or closed: { '2026-12': true }
  const [dialog, setDialog] = useState(null) // { action: 'add' | 'edit' | 'delete', type, entry }
  const [options, setOptions] = useState(null) // the tab the options open on: 'password' | 'investments'
  const [message, setMessage] = useState(user.lookOnly ? WELCOME_TO_THE_DEMO : null) // { text, icon }

  const brokers = useBrokers(reloads, onSessionEnded, user.lookOnly)
  const endSession = useEffectEvent(onSessionEnded)

  useEffect(() => {
    let outdated = false // the user has already moved on to another year
    Promise.all([api.categories(), api.years(), api.yearSummary(year), api.yearSummary(year - 1), api.entries(year)])
      .then(([categories, years, summary, previous, entries]) => {
        if (outdated) return
        setData({ categories, years, summary, previous, entries })
        setFailed(false)
      })
      .catch((error) => {
        if (outdated) return
        if (error.status === 401) endSession()
        else setFailed(true)
      })
    return () => { outdated = true }
  }, [year, reloads])

  const past = useMemo(() => data && pastYears(data.years, thisYear()), [data])
  const flow = useMemo(() => data && yearFlow(data.entries), [data])
  useEffect(() => { if (flow) moveSun(sunHeight(flow)) }, [flow])

  const reload = () => setReloads((count) => count + 1)
  const closeDialog = () => setDialog(null)
  const add = (type) => setDialog({ action: 'add', type })
  const edit = (entry) => setDialog({ action: 'edit', type: entry.type, entry })
  const remove = (entry) => setDialog({ action: 'delete', type: entry.type, entry })

  // A page that stays open overnight moves on to the new day and, in January, to the new year
  useNewDay((before) => {
    if (year === yearOf({ date: before })) {
      setYear(thisYear())
      setPickedMonth(null)
    }
    reload()
  })

  /** Starts with the latest month of a year, and with all of its entries. */
  function openYear(wanted) {
    setYear(wanted)
    setPickedMonth(null)
    setFilters(NO_FILTERS)
  }

  // The past data is the way into an earlier year, and also the way out of it
  if (view !== viewBefore) {
    setViewBefore(view)
    if (view === 'past' && year !== thisYear()) openYear(thisYear())
  }

  /** Brings an entry that was just written down into view. */
  function show(saved) {
    setOpenMonths((open) => ({ ...open, [saved.date.slice(0, 7)]: true }))
    reload()
    if (view === 'past') {
      if (yearOf(saved) < thisYear()) return // it counts on its year's card
      openView('overview')
    }
    setPickedMonth(monthOf(saved))
    setYear(yearOf(saved))
  }

  function handleSaved(saved) {
    const isNew = dialog.action === 'add'
    if (isNew) setFilters(NO_FILTERS) // so the new entry is not filtered out of view
    setMessage({ text: `${isNew ? 'Added' : 'Saved'} ${saved.description}, ${money(saved.amount)}` })
    closeDialog()
    show(saved)
    if (isNew && (saved.type === 'income' || saved.type === 'investment')) throwCoins()
    else touchWater()
  }

  function handleDeleted(entry) {
    setMessage({ text: `Deleted ${entry.description}`, icon: 'trash' })
    closeDialog()
    reload()
    touchWater()
  }

  function handlePasswordChanged() {
    setMessage({ text: 'Password changed. Other devices were logged out.' })
    setOptions(null)
  }

  async function handleLogout() {
    try {
      await api.logout()
    } catch (error) {
      if (error.status !== 401) return setMessage({ text: 'Couldn’t log out. Try again in a moment.', icon: 'close' })
    }
    onLoggedOut()
  }

  function openLedger(wanted) {
    setFilters({ ...NO_FILTERS, ...wanted })
    openView('ledger')
  }

  function openSpending(wanted) {
    setCategory(wanted)
    openView('spending')
  }

  const labels = useMemo(() => ({
    [api.INCOME]: 'Income',
    [api.SAVINGS]: 'Savings and investments',
    ...Object.fromEntries((data?.categories ?? []).map(({ code, label }) => [code, label])),
  }), [data])
  const isThisYear = data?.summary.year === thisYear()

  return (
    <motion.div className="page" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <Header
        user={user}
        year={year}
        years={data?.years ?? []}
        view={view}
        headline={data ? headlineFor(view, data, flow, past) : { amount: null, words: `Hello, ${user.name.split(' ')[0]}.` }}
        onYear={(chosen) => {
          setYear(chosen)
          if (view === 'past') openView('overview')
        }}
        onAdd={() => add('expense')}
        onOptions={() => setOptions('password')}
        onLogout={handleLogout}
      />

      <main aria-busy={data?.summary.year !== year}>
        {failed && (
          <div className="banner glass" role="alert">
            <p>Couldn’t load your ledger. The server may be restarting.</p>
            <button type="button" className="button" onClick={reload}>Try again</button>
          </div>
        )}
        {!data && !failed && <p className="visually-hidden" role="status">Loading your ledger…</p>}
        {/* Each view starts at its top, also when the one before it was scrolled down */}
        <AnimatePresence mode="wait" onExitComplete={() => scrollTo(0, 0)}>
          {data && view === 'overview' && (
            <Overview
              key="overview"
              data={data}
              flow={flow}
              labels={labels}
              month={pickedMonth ?? latestMonth(data.entries, isThisYear)}
              isThisYear={isThisYear}
              onMonth={setPickedMonth}
              onAdd={add}
              onEdit={edit}
              onSpending={openSpending}
              onLedger={openLedger}
              brokers={brokers}
              onConnect={() => setOptions('investments')}
            />
          )}
          {data && view === 'spending' && (
            <Spending
              key="spending"
              data={data}
              flow={flow}
              labels={labels}
              isThisYear={isThisYear}
              category={category}
              onCategory={setCategory}
              onLedger={openLedger}
              onAdd={() => add('expense')}
            />
          )}
          {data && view === 'ledger' && (
            <Ledger
              key="ledger"
              data={data}
              labels={labels}
              filters={filters}
              onFilter={setFilters}
              openMonths={openMonths}
              onOpenMonths={setOpenMonths}
              onEdit={edit}
              onDelete={remove}
              onAdd={() => add('expense')}
            />
          )}
          {data && view === 'past' && (
            <Past
              key="past"
              years={past}
              onOpen={(wanted) => {
                openYear(wanted)
                openView('overview')
              }}
              onMonth={(wanted, month) => {
                openYear(wanted)
                openLedger({ month })
              }}
              onAdd={() => add('expense')}
            />
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {dialog && (
          <Modal key={dialog.action} title={DIALOG_TITLES[dialog.action](dialog.type)} onClose={closeDialog}>
            {dialog.action === 'delete' ? (
              <DeleteEntry entry={dialog.entry} onDeleted={handleDeleted} onCancel={closeDialog} onSessionEnded={onSessionEnded} />
            ) : (
              <EntryForm
                type={dialog.type}
                entry={dialog.entry}
                categories={data?.categories ?? []}
                onType={(type) => setDialog({ ...dialog, type })}
                onSaved={handleSaved}
                onDelete={dialog.entry && (() => remove(dialog.entry))}
                onCancel={closeDialog}
                onSessionEnded={onSessionEnded}
              />
            )}
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {data && options && (
          <Modal title="Options" onClose={() => setOptions(null)}>
            <Options
              user={user}
              brokers={brokers.list ?? []}
              startOn={options}
              onPasswordChanged={handlePasswordChanged}
              onBroker={brokers.keep}
              onCancel={() => setOptions(null)}
              onSessionEnded={onSessionEnded}
            />
          </Modal>
        )}
      </AnimatePresence>

      <Toast message={message} onGone={() => setMessage(null)} />
    </motion.div>
  )
}

/** The month the dial starts on: this month or, in other years, the last one with an entry. */
function latestMonth(entries, isThisYear) {
  if (isThisYear) return monthOf({ date: today() })
  return entries.length > 0 ? monthOf(entries.at(-1)) : 12
}

/**
 * What the year comes down to, in one line: an amount, if there is one to show, and the words after it.
 * Only the ledger's balance is given to the paisa.
 */
function headlineFor(view, { summary, entries }, { cameIn, spent, kept, count }, past) {
  if (view === 'past') return headlineOf(past)
  const isThisYear = summary.year === thisYear()
  const when = isThisYear ? 'this year.' : `in ${summary.year}.`
  if (view === 'ledger') {
    const balance = ledgerFor(entries, summary.openingBalance, NO_FILTERS).balance / 100
    if (balance < 0) return { amount: -balance, words: 'short.' }
    return { amount: balance, words: isThisYear ? 'in hand.' : `in hand after ${summary.year}.` }
  }
  if (count === 0) return { amount: null, words: isThisYear ? 'A clear year ahead.' : `Nothing recorded in ${summary.year}.` }
  if (view === 'spending' || cameIn === 0) return { amount: Math.round(spent), words: `spent ${when}` }
  if (kept === 0) return { amount: null, words: 'Every rupee that came in was spent.' }
  if (kept < 0 && summary.openingBalance + kept >= 0) return { amount: Math.round(-kept), words: 'used from earlier years.' }
  return { amount: Math.round(Math.abs(kept)), words: `${kept > 0 ? 'kept' : 'over'} ${when}` }
}

/** What all the past years come down to together. */
function headlineOf(years) {
  const when = `before ${thisYear()}.`
  if (years.length === 0) return { amount: null, words: `Nothing ${when}` }
  const [cameIn, spent, kept] = ['cameIn', 'spent', 'kept'].map((part) => sumOf(years.map(({ flow }) => flow[part])))
  if (cameIn === 0) return { amount: Math.round(spent), words: `spent ${when}` }
  return { amount: Math.round(Math.abs(kept)), words: `${kept < 0 ? 'overspent' : 'kept'} ${when}` }
}
