import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import * as api from './api.js'
import { useBrokers } from './brokers.js'
import DeleteEntry from './entry/DeleteEntry.jsx'
import EntryForm from './entry/EntryForm.jsx'
import { dayOf, fullDate, money, monthOf, shortDate, thisMonth, thisYear, today, yearOf } from './format.js'
import Header from './Header.jsx'
import { monthOfYear, pastYears, periodFlow, sumOf, sunHeight } from './insights.js'
import { NO_FILTERS, titleOf } from './ledger.js'
import Ledger from './ledger/Ledger.jsx'
import { useNewDay } from './newDay.js'
import { placeBefore, useNewVersion } from './newVersion.js'
import Options from './options/Options.jsx'
import Overview from './overview/Overview.jsx'
import Past from './past/Past.jsx'
import { firstShown, fullNameOf, nearestDay, timeOf } from './period.js'
import Portfolio from './portfolio/Portfolio.jsx'
import TargetForm from './portfolio/TargetForm.jsx'
import { moveSun, touchWater } from './scene/sky.js'
import Spending from './spending/Spending.jsx'
import { now, portfolioOf, progressOf } from './targets.js'
import { throwCoins } from './ui/coins.js'
import Modal from './ui/Modal.jsx'
import Toast from './ui/Toast.jsx'
import { hasPeriod, openView, useView } from './views.js'

const DIALOG_TITLES = {
  add: () => 'Add an entry',
  edit: (type) => `Edit ${type}`,
  delete: (type) => `Delete this ${type}?`,
}

/** For visitors, who only get to look at the demo account. */
const WELCOME_TO_THE_DEMO = { text: 'This is a demo. Look around, nothing here can be changed.', icon: 'search' }
const UPDATED = { text: 'This is the new version of the app.', icon: 'refresh' }

export default function Dashboard({ user, onLoggedOut, onSessionEnded }) {
  const view = useView()
  const [viewBefore, setViewBefore] = useState(view)
  const [place] = useState(placeBefore) // { year, month }, if the page was only loaded again for a new version
  const [year, setYear] = useState(place?.year ?? thisYear())
  const [month, setMonth] = useState(place ? place.month : thisMonth()) // null for the whole year
  const [reloads, setReloads] = useState(0) // add one to fetch everything again
  const [data, setData] = useState(null) // of the whole year
  const [failed, setFailed] = useState(false)
  const [category, setCategory] = useState(null) // the category that is open in the spending view
  const [filters, setFilters] = useState(NO_FILTERS)
  const [openMonths, setOpenMonths] = useState({}) // the ledger's months that were opened or closed: { '2026-12': true }
  const [dialog, setDialog] = useState(null) // { action: 'add' | 'edit' | 'delete', type, entry }
  const [aim, setAim] = useState(null) // the target that is being set: { target: { year, amount } | null, isLater }
  const [options, setOptions] = useState(null) // the tab the options open on: 'password' | 'investments'
  const [message, setMessage] = useState(place ? UPDATED : user.lookOnly ? WELCOME_TO_THE_DEMO : null) // { text, icon }

  const brokers = useBrokers(reloads, onSessionEnded, user.lookOnly)
  const endSession = useEffectEvent(onSessionEnded)

  useEffect(() => {
    let outdated = false // the user has already moved on to another year
    Promise.all([
      api.categories(), api.years(), api.yearSummary(year), api.yearSummary(year - 1), api.entries(year), api.entries(year - 1),
      api.targets(),
    ])
      .then(([categories, years, summary, previous, entries, entriesBefore, { targets, targetHistory }]) => {
        if (outdated) return
        setData({ categories, years, summary, previous, entries, entriesBefore, targets, targetHistory })
        setFailed(false)
      })
      .catch((error) => {
        if (outdated) return
        if (error.status === 401) endSession()
        else setFailed(true)
      })
    return () => { outdated = true }
  }, [year, reloads])

  const labels = useMemo(() => ({
    [api.INCOME]: 'Income',
    [api.SAVINGS]: 'Savings and investments',
    ...Object.fromEntries((data?.categories ?? []).map(({ code, label }) => [code, label])),
  }), [data])
  const past = useMemo(() => data && pastYears(data.years, thisYear()), [data])
  const portfolio = useMemo(() => data && portfolioOf(data, brokers.list ?? [], now()), [data, brokers.list])
  const shown = useMemo(() => data && partOf(data, month), [data, month])
  const flow = useMemo(() => shown && periodFlow(shown), [shown])
  useEffect(() => { if (flow) moveSun(sunHeight(flow)) }, [flow])

  const reload = () => setReloads((count) => count + 1)
  const closeDialog = () => setDialog(null)
  const add = (type) => setDialog({ action: 'add', type })
  const edit = (entry) => setDialog({ action: 'edit', type: entry.type, entry })
  const remove = (entry) => setDialog({ action: 'delete', type: entry.type, entry })

  // A page that stays open overnight on the current month or year moves on with the calendar
  useNewDay((before) => {
    const wasNow = { year: yearOf({ date: before }), month: monthOf({ date: before }) }
    if (year === wasNow.year && (month === null || month === wasNow.month)) {
      setYear(thisYear())
      if (month) setMonth(thisMonth())
    }
    reload()
  })
  useNewVersion({ year, month })

  /** Starts with a whole year, or with the current month if it is this year, and with all of the entries. */
  function openYear(wanted) {
    setYear(wanted)
    setMonth(firstShown(wanted))
    setFilters(NO_FILTERS)
  }

  // The past data is the way into an earlier year, and also the way out of it. The targets begin with today.
  if (view !== viewBefore) {
    setViewBefore(view)
    if (!hasPeriod(view) && year !== thisYear()) openYear(thisYear())
  }

  /** Brings an entry that was just written down into view. */
  function show(saved) {
    setOpenMonths((open) => ({ ...open, [saved.date.slice(0, 7)]: true }))
    reload()
    if (view === 'targets') return // it counts there, too, if it was invested
    if (view === 'past') {
      if (yearOf(saved) < thisYear()) return // it counts on its year's card
      openView('overview')
    }
    setYear(yearOf(saved))
    if (month) setMonth(monthOf(saved))
  }

  function handleSaved(saved) {
    const isNew = dialog.action === 'add'
    if (isNew) setFilters(NO_FILTERS) // so the new entry is not filtered out of view
    const day = yearOf(saved) === thisYear() ? shortDate(saved) : fullDate(saved)
    setMessage({
      text: `${isNew ? 'Added' : 'Saved'} ${titleOf(saved, labels)}, ${money(saved.amount)}${saved.date === today() ? '' : ` on ${day}`}`,
    })
    closeDialog()
    show(saved)
    if (isNew && (saved.type === 'income' || saved.type === 'investment')) throwCoins()
    else touchWater()
  }

  function handleDeleted(entry) {
    setMessage({ text: `Deleted ${titleOf(entry, labels)}`, icon: 'trash' })
    closeDialog()
    reload()
    touchWater()
  }

  function handleTargetSaved({ targets, targetHistory }, message) {
    setData((loaded) => ({ ...loaded, targets, targetHistory }))
    setMessage(message)
    setAim(null)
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

  const period = hasPeriod(view) ? { year, month } : { year: thisYear(), month: null }
  let headline = { amount: null, words: `Hello, ${user.name.split(' ')[0]}.` }
  if (data && hasPeriod(view)) headline = headlineFor(view, shown.summary, flow)
  else if (data) headline = view === 'past' ? headlineOf(past) : headlineTo(data.targets, portfolio)
  const addUsual = () => add(view === 'targets' ? 'investment' : 'expense')

  return (
    <motion.div className="page" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <Header
        user={user}
        period={period}
        years={data?.years ?? []}
        view={view}
        headline={headline}
        onYear={(chosen) => {
          setYear(chosen)
          setMonth(firstShown(chosen))
          if (!hasPeriod(view)) openView('overview')
        }}
        onMonth={setMonth}
        onAdd={addUsual}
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
              shown={shown}
              flow={flow}
              labels={labels}
              onMonth={setMonth}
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
              categories={data.categories}
              shown={shown}
              flow={flow}
              labels={labels}
              category={category}
              onCategory={setCategory}
              onMonth={setMonth}
              onLedger={openLedger}
              onAdd={() => add('expense')}
            />
          )}
          {data && view === 'ledger' && (
            <Ledger
              key="ledger"
              categories={data.categories}
              shown={shown}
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
              onMonth={(wanted, wantedMonth) => {
                openYear(wanted)
                setMonth(wantedMonth)
                openView('ledger')
              }}
              onAdd={() => add('expense')}
            />
          )}
          {data && view === 'targets' && (
            <Portfolio
              key="targets"
              targets={data.targets}
              history={data.targetHistory}
              portfolio={portfolio}
              brokers={brokers}
              onSet={setAim}
              onConnect={() => setOptions('investments')}
            />
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {dialog && (
          <Modal key={dialog.action} title={DIALOG_TITLES[dialog.action](dialog.type)} onClose={closeDialog}>
            {dialog.action === 'delete' ? (
              <DeleteEntry entry={dialog.entry} title={titleOf(dialog.entry, labels)} onDeleted={handleDeleted} onCancel={closeDialog} onSessionEnded={onSessionEnded} />
            ) : (
              <EntryForm
                type={dialog.type}
                entry={dialog.entry}
                date={nearestDay(period)}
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
        {aim && (
          <Modal title={`Target for ${aim.isLater ? 'a future year' : thisYear()}`} onClose={() => setAim(null)}>
            <TargetForm {...aim} portfolio={portfolio} onSaved={handleTargetSaved} onCancel={() => setAim(null)} onSessionEnded={onSessionEnded} />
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

/** What the views show: one month of the year that was loaded or, without a month, all of it. */
function partOf(data, month) {
  if (!month) return data
  const isNow = timeOf({ year: data.summary.year, month }) === 'now'
  return monthOfYear(data, month, isNow ? dayOf({ date: today() }) : undefined)
}

/**
 * What the year or month on screen comes down to, in one line: an amount, if there is one to show, and the words after
 * it. Only the ledger's balance is given to the paisa.
 */
function headlineFor(view, period, { cameIn, spent, kept, count, before, after }) {
  const time = timeOf(period)
  const name = fullNameOf(period)
  const unit = period.month ? 'month' : 'year'
  if (view === 'ledger') {
    return { amount: Math.abs(after), words: `${after < 0 ? 'short' : 'in hand'}${time === 'now' ? '' : ` after ${name}`}.` }
  }
  if (count === 0) {
    if (time === 'ahead') return { amount: null, words: `${name} is still to come.` }
    return { amount: null, words: time === 'now' ? `Nothing recorded this ${unit} yet.` : `Nothing recorded in ${name}.` }
  }
  const when = time === 'now' ? `this ${unit}.` : `in ${name}.`
  if (view === 'spending' || cameIn === 0) return { amount: Math.round(spent), words: `spent ${when}` }
  if (kept === 0) return { amount: null, words: 'Every rupee that came in was spent.' }
  if (kept < 0 && before + kept >= 0) return { amount: Math.round(-kept), words: `used from earlier ${unit}s.` }
  return { amount: Math.round(Math.abs(kept)), words: `${kept > 0 ? 'kept' : 'over'} ${when}` }
}

/** What is missing until the nearest target. */
function headlineTo([nearest], { worth, pace }) {
  if (!nearest) return { amount: null, words: 'Where should your money be?' }
  const { toGo } = progressOf(nearest, worth, pace, now())
  if (toGo === 0) return { amount: null, words: `Your target for ${nearest.year} is reached.` }
  return { amount: Math.ceil(toGo), words: `to go ${nearest.year === thisYear() ? 'in' : 'until'} ${nearest.year}.` }
}

/** What all the past years come down to together. */
function headlineOf(years) {
  const when = `before ${thisYear()}.`
  if (years.length === 0) return { amount: null, words: `Nothing ${when}` }
  const [cameIn, spent, kept] = ['cameIn', 'spent', 'kept'].map((part) => sumOf(years.map(({ flow }) => flow[part])))
  if (cameIn === 0) return { amount: Math.round(spent), words: `spent ${when}` }
  return { amount: Math.round(Math.abs(kept)), words: `${kept < 0 ? 'overspent' : 'kept'} ${when}` }
}
