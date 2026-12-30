import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import * as api from './api.js'
import { useBrokers } from './brokers.js'
import { togetherOf } from './contributions.js'
import DeleteEntry from './entry/DeleteEntry.jsx'
import EntryForm from './entry/EntryForm.jsx'
import { dayOf, fullDate, money, monthOf, shortDate, thisMonth, thisYear, today, yearOf } from './format.js'
import Header from './Header.jsx'
import { cashToday, dataOf, monthOfYear, pastYears, periodFlow, sumOf } from './insights.js'
import { NO_FILTERS, titleOf } from './ledger.js'
import { CorrectForm, OpeningForm } from './ledger/BalanceForms.jsx'
import Ledger from './ledger/Ledger.jsx'
import { areIn, dueSoon, nameOfMonth, paidMonths, periodOf, remindersFor } from './monthly.js'
import MonthlyDialogs from './monthly/MonthlyDialogs.jsx'
import Notifications from './monthly/Notifications.jsx'
import Reminders from './monthly/Reminders.jsx'
import { useNewDay } from './newDay.js'
import { placeBefore, useNewVersion } from './newVersion.js'
import { reminderIn, signOff, useNotifications } from './notifications.js'
import Options from './options/Options.jsx'
import Overview from './overview/Overview.jsx'
import Past from './past/Past.jsx'
import { firstShown, fullNameOf, nearestDay, timeOf } from './period.js'
import DeletePastYear from './portfolio/DeletePastYear.jsx'
import PastYearForm from './portfolio/PastYearForm.jsx'
import Portfolio from './portfolio/Portfolio.jsx'
import TargetForm from './portfolio/TargetForm.jsx'
import {
  isJoint, lastOpened, ledgersFor, newsOf, peopleOf, rememberOpened, titleOf as nameOf, useRegularLook,
} from './profiles.js'
import EndProfile from './profiles/EndProfile.jsx'
import Invitations from './profiles/Invitations.jsx'
import NameForm from './profiles/NameForm.jsx'
import People from './profiles/People.jsx'
import { partNow } from './scene/day.js'
import { touchWater } from './scene/sky.js'
import Spending from './spending/Spending.jsx'
import { now, pastTargetsOf, portfolioOf, progressOf, worthIn } from './targets.js'
import { throwCoins } from './ui/coins.js'
import Modal from './ui/Modal.jsx'
import Toast from './ui/Toast.jsx'
import { hasPeriod, openView, useView } from './views.js'

const DIALOG_TITLES = {
  add: () => 'Add an entry',
  edit: (type) => `Edit ${type}`,
  delete: (type) => `Delete this ${type}?`,
}
const AIM_TITLES = {
  set: ({ isLater }) => `Target for ${isLater ? 'a future year' : thisYear()}`,
  past: ({ past }) => (past ? `Edit ${past.year}` : 'Add a past year'),
  deletePast: ({ past }) => `Delete ${past.year}?`,
}
const PROFILE_TITLES = {
  create: () => 'New joint profile',
  people: ({ name }) => name,
  rename: ({ name }) => `Rename ${name}`,
  end: ({ name, owner }, user) => `${owner === user.username ? 'Delete' : 'Leave'} ${name}?`,
}

const GREETINGS = { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Good evening' }

/** For visitors, who only get to look at the demo account. */
const WELCOME_TO_THE_DEMO = { text: 'This is a demo. Look around, nothing here can be changed.', icon: 'search' }
const UPDATED = { text: 'This is the new version of the app.', icon: 'refresh' }

/** What of their own someone can add to a joint profile: the money at their brokers, and their average month. */
const SHARED = {
  contributions: { words: 'investments', add: api.addMyBrokers, takeOut: api.takeMyBrokersOut },
  pace: { words: 'averages', add: api.addMyPace, takeOut: api.takeMyPaceOut },
}

/** What MonthlyDialogs shows for a notification: the payment it is about, or all of the month if it is about more than one. */
const dialogFor = ({ month, payment }) => (payment ? { action: 'payment', id: payment, month, isFromList: true } : { action: 'list', month })

export default function Dashboard({ user, androidApp, onLoggedOut, onSessionEnded }) {
  const view = useView()
  const [viewBefore, setViewBefore] = useState(view)
  const [place] = useState(placeBefore) // { year, month }, if the page was only loaded again for a new version
  const [reminder] = useState(() => reminderIn(location.search)) // the one that somebody pressed to get here
  // The id of a joint profile, null for one's own
  const [opened, setOpened] = useState(() => (reminder ? reminder.profile : lastOpened(user.username)))
  const [known, setKnown] = useState({ profiles: [], invitations: [] }) // everything that can be opened, and may be joined
  const [year, setYear] = useState(place?.year ?? thisYear())
  const [month, setMonth] = useState(place ? place.month : thisMonth()) // null for the whole year
  const [reloads, setReloads] = useState(0) // add one to fetch everything again
  const [data, setData] = useState(null) // of the whole year, with the profile it is from
  const [failed, setFailed] = useState(false)
  const [category, setCategory] = useState(null) // the category that is open in the spending view
  const [person, setPerson] = useState(null) // whose spending it shows. Null for everyone's
  const [filters, setFilters] = useState(NO_FILTERS)
  const [openMonths, setOpenMonths] = useState({}) // the ledger's months that were opened or closed: { '2026-12': true }
  // Forms keep the profile they were opened in, so that nothing is ever written into another one. A new entry can be for any of
  // the ledgers: { action: 'add' | 'edit' | 'delete', type, entry, profile, ledgers, isMonthly, date }
  const [dialog, setDialog] = useState(null)
  const [monthly, setMonthly] = useState(reminder && dialogFor(reminder)) // what MonthlyDialogs shows
  const [balance, setBalance] = useState(null) // the one that is being set: { action: 'opening' | 'correct', profile }
  // The target that is being set: { action: 'set', target: { year, amount } | null, isLater, profile }, or for a year that is
  // over { action: 'past' | 'deletePast', past, profile }, where past is one of pastTargetsOf, or null to add another
  const [aim, setAim] = useState(null)
  const [circle, setCircle] = useState(null) // { action: 'create' | 'people' | 'rename' | 'end', id } of a joint profile
  const [bellIsOpen, setBellIsOpen] = useState(false) // whether the notifications are on screen
  const [options, setOptions] = useState(null) // the tab the options open on: 'password' | 'investments'
  const [message, setMessage] = useState(place ? UPDATED : user.lookOnly ? WELCOME_TO_THE_DEMO : null) // { text, icon }

  const brokers = useBrokers(reloads, onSessionEnded, user.lookOnly)
  const notifications = useNotifications(user, openReminder, onSessionEnded)
  const endSession = useEffectEvent(onSessionEnded)
  const goHome = useEffectEvent(() => {
    const gone = known.profiles.find(({ id }) => id === opened)
    setMessage({ text: `${gone?.name ?? 'That joint profile'} was deleted, or you were taken out of it.`, icon: 'people' })
    openProfile(null)
  })
  const onLoaded = useEffectEvent(takeOver)

  useEffect(() => {
    let outdated = false // the user has already moved on to another year or profile
    async function load() {
      const asking = api.profiles()
      if (opened) await asking // first, so that what the others write down meanwhile is seen as a change of this revision
      const [latest, categories, years, summary, previous, entries, entriesBefore, targets, items, pace, contributions] = await Promise.all([
        asking, api.categories(), api.years(opened), api.yearSummary(opened, year), api.yearSummary(opened, year - 1),
        api.entries(opened, year), api.entries(opened, year - 1), api.targets(opened),
        api.monthly(opened), api.pace(opened), opened && api.contributions(opened),
      ])
      if (outdated) return
      const profile = latest.profiles.find(({ id }) => id === opened) ?? latest.profiles[0]
      onLoaded(latest)
      setData({ profile, categories, years, summary, previous, entries, entriesBefore, ...targets, monthly: items, pace, contributions })
      setFailed(false)
    }
    load().catch((error) => {
      if (outdated) return
      if (error.status === 401) endSession()
      else if (error.status === 404 && opened) goHome()
      else setFailed(true)
    })
    return () => { outdated = true }
  }, [year, opened, reloads])

  const labels = useMemo(() => ({
    [api.INCOME]: 'Income',
    [api.SAVINGS]: 'Savings and investments',
    ...Object.fromEntries((data?.categories ?? []).map(({ code, label }) => [code, label])),
  }), [data])
  const profile = data && (known.profiles.find(({ id }) => id === data.profile.id) ?? data.profile)
  const joint = profile !== null && isJoint(profile)
  const people = useMemo(() => data && peopleOf(data.profile, [...data.entriesBefore, ...data.entries]), [data])
  const past = useMemo(() => data && pastYears(data.years, thisYear()), [data])
  const years = useMemo(() => {
    const [next, withEntries] = [thisYear() + 1, (data?.years ?? []).map((item) => item.year)]
    return data && areIn(data.monthly, next) ? [...withEntries, next] : withEntries
  }, [data])
  const mine = useMemo(
    () => ({ username: user.username, brokers: brokers.list, areSamples: brokers.areSamples }),
    [user, brokers.list, brokers.areSamples],
  )
  // Nobody's brokers count in a joint profile before they were added to it, because the others see how much is there
  const together = useMemo(
    () => (joint ? togetherOf(profile, data.contributions, mine, thisYear()) : undefined),
    [joint, profile, data, mine],
  )
  const portfolio = useMemo(() => data && portfolioOf(data, brokers.list ?? [], now(), together), [data, brokers.list, together])
  const pastTargets = useMemo(() => data && pastTargetsOf(data), [data])
  const paid = useMemo(() => data && paidMonths(data.monthly), [data])
  const shown = useMemo(() => data && partOf(data, month), [data, month])
  const flow = useMemo(() => shown && periodFlow(shown), [shown])
  const reader = people?.includes(person) ? person : null
  const report = useMemo(() => {
    if (!data || !reader) return { shown, flow, monthly: data?.monthly }
    const own = dataOf(data, reader)
    const part = partOf(own, month)
    return { shown: part, flow: periodFlow(part), monthly: own.monthly }
  }, [data, month, reader, shown, flow])

  const reload = () => setReloads((count) => count + 1)
  const closeDialog = () => setDialog(null)
  const open = (action, type, entry) => { if (profile) setDialog({ action, type, entry, profile }) }
  /** A new entry is an expense, since most are, and for a joint profile if there is one, until the form is told otherwise. */
  function start(more) {
    if (!profile) return
    const ledgers = ledgersFor(known.profiles, profile)
    setDialog({ action: 'add', type: 'expense', profile: ledgers[0], ledgers, ...more })
  }
  const add = () => start()
  /** What was paid for a month opens as that, because it can't be changed. */
  function edit(entry) {
    const payment = isPayment(entry) && paid.get(entry.id)
    if (payment) setMonthly({ action: 'payment', id: payment.item.id, month: payment.month })
    else open('edit', entry.type, entry)
  }
  const isPayment = (entry) => entry.type !== 'income' && paid.has(entry.id)
  const remove = (entry) => open('delete', entry.type, entry)

  /** Without an id it is one's own. */
  function openProfile(id) {
    setOpened(id)
    rememberOpened(user.username, id)
    setFilters(NO_FILTERS)
    setOpenMonths({})
    setCategory(null)
    setPerson(null)
  }

  /** Somebody pressed a notification while the app was open. */
  function openReminder(pressed) {
    if (pressed.profile !== opened) openProfile(pressed.profile)
    openYear(thisYear())
    openView('overview')
    setBellIsOpen(false)
    setMonthly(dialogFor(pressed))
    reload() // the payment may be newer than this page
  }

  /** Tells what the others did about invitations, such as accepting one. */
  function takeOver(latest) {
    const news = newsOf(known, latest)
    if (news) setMessage({ text: news, icon: 'people' })
    setKnown(latest)
  }

  useRegularLook(known, (latest) => {
    if (!data) return
    const isChanged = latest.profiles.find(({ id }) => id === data.profile.id)?.revision !== data.profile.revision
    if (isChanged) reload()
    else takeOver(latest)
  }, onSessionEnded)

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
    if (month || !saved.id) setMonth(monthOf(saved)) // without an id it is not in the ledger yet, but a reminder in its month
  }

  /** Opens another ledger on an entry that was just written into it. */
  function showIn(ledger, entry) {
    openProfile(isJoint(ledger) ? ledger.id : null)
    setYear(yearOf(entry))
    setMonth(monthOf(entry))
    setOpenMonths({ [entry.date.slice(0, 7)]: true })
    openView('ledger')
  }

  function handleSaved(saved, comesBack) {
    const isNew = dialog.action === 'add'
    const ledger = dialog.profile
    const day = yearOf(saved) === thisYear() ? shortDate(saved) : fullDate(saved)
    const when = comesBack ? ' every month' : saved.date === today() ? '' : ` on ${day}`
    const what = `${titleOf(saved, labels)}, ${money(saved.amount)}${when}`
    closeDialog()
    if (ledger.id === profile.id) {
      setMessage({ text: `${isNew ? 'Added' : 'Saved'} ${what}` })
      if (isNew) setFilters(NO_FILTERS) // so the new entry is not filtered out of view
      show(saved)
    } else {
      const where = isJoint(ledger) ? nameOf(ledger, known.profiles) : 'your own ledger'
      setMessage({ text: `Added to ${where}: ${what}`, action: { label: 'Show', onPress: () => showIn(ledger, saved) } })
    }
    if (isNew && (saved.type === 'income' || saved.type === 'investment')) throwCoins()
    else touchWater()
  }

  function handleDeleted(entry) {
    setMessage({ text: `Deleted ${titleOf(entry, labels)}`, icon: 'trash' })
    closeDialog()
    reload()
    touchWater()
  }

  function handleMonthChanged(message) {
    setMessage(message)
    reload()
    touchWater()
  }

  const adjust = ({ item, month: due }) => setMonthly({ action: 'payment', id: item.id, month: due })
  const showMonths = () => setMonthly({ action: 'list', month: nearestDay(period).slice(0, 7) })

  /** Marks a month as paid, straight from its reminder. Tells whether that worked. */
  async function pay({ item, month: due, amount }) {
    try {
      await api.payMonth(profile.id, item.id, due, amount)
    } catch (error) {
      if (error.status === 401) onSessionEnded()
      else setMessage({ text: error.errors?.form ?? 'That didn’t work. Try again in a moment.', icon: 'close' })
      if (error.status === 404) reload() // someone else has stopped it
      return false
    }
    const when = due === today().slice(0, 7) ? '' : ` for ${nameOfMonth(due)}`
    handleMonthChanged({ text: `Paid ${titleOf(item, labels)}${when}, ${money(amount)}` })
    return true
  }

  function handleBalanceSaved(message) {
    setMessage(message)
    setBalance(null)
    reload()
    touchWater()
  }

  /** Adds something of the user's own to the joint profile, or takes it out again. kind: one of SHARED */
  async function share(kind, isIn) {
    const { id, name } = profile
    const { words, add, takeOut } = SHARED[kind]
    try {
      const latest = await (isIn ? add(id) : takeOut(id))
      setData((loaded) => (loaded.profile.id === id ? { ...loaded, [kind]: latest } : loaded))
    } catch (error) {
      if (error.status === 401) onSessionEnded()
      else setMessage({ text: 'That didn’t work. Try again in a moment.', icon: 'close' })
      return
    }
    if (isIn) {
      setMessage({ text: `Added your ${words}. Everyone in ${name} sees them now.` })
      throwCoins()
    } else {
      setMessage({ text: `Took your ${words} out. Only you see them now.`, icon: 'person' })
      touchWater()
    }
  }

  function handleTargetSaved(targets, message) {
    setData((loaded) => (loaded.profile.id === aim.profile.id ? { ...loaded, ...targets } : loaded))
    setMessage(message)
    setAim(null)
    touchWater()
  }

  /** The new profile opens, and asks for the people to share it with. */
  function handleCreated(latest, name) {
    const { id } = latest.profiles.find((item) => item.name === name && item.owner === user.username)
    setKnown(latest)
    openProfile(id)
    setCircle({ action: 'people', id })
  }

  function handleRenamed(latest) {
    setKnown(latest)
    setCircle({ ...circle, action: 'people' })
  }

  function handleEnded() {
    const { name, owner } = known.profiles.find(({ id }) => id === circle.id)
    setMessage(owner === user.username ? { text: `Deleted ${name}`, icon: 'trash' } : { text: `You left ${name}`, icon: 'logout' })
    setCircle(null)
    openProfile(null)
  }

  function handleJoined(latest, { id, name }) {
    setKnown(latest)
    setMessage({ text: `You joined ${name}`, icon: 'people' })
    openProfile(id)
    touchWater()
  }

  function handleAnswerFailed(isGone) {
    setMessage({ text: isGone ? 'This invitation was taken back.' : 'That didn’t work. Try again in a moment.', icon: 'close' })
    reload()
  }

  function handlePasswordChanged() {
    setMessage({ text: 'Password changed. Other devices were logged out.' })
    setOptions(null)
  }

  async function handleLogout() {
    try {
      if (notifications.name) await api.turnOffReminders(notifications.name) // now, while the backend knows whose device this is
      await api.logout()
    } catch (error) {
      if (error.status !== 401) return setMessage({ text: 'Couldn’t log out. Try again in a moment.', icon: 'close' })
    }
    await signOff() // somebody else may use this device next
    onLoggedOut()
  }

  function openLedger(wanted) {
    setFilters({ ...NO_FILTERS, ...wanted })
    openView('ledger')
  }

  /** The spending, on everything or on one category, by everyone or by one person. */
  function openSpending(wanted, by = null) {
    setCategory(wanted)
    setPerson(by)
    openView('spending')
  }

  const period = hasPeriod(view) ? { year, month } : { year: thisYear(), month: null }
  let headline = { amount: null, words: `${GREETINGS[partNow()]}, ${user.name.split(' ')[0]}.` }
  if (data && view === 'spending') headline = headlineFor(view, report.shown.summary, report.flow, reader)
  else if (data && view === 'ledger') headline = headlineOfLedger(shown, flow)
  else if (data && hasPeriod(view)) headline = headlineFor(view, shown.summary, flow)
  else if (data) headline = view === 'past' ? headlineOf(past) : headlineTo(data.targets, portfolio)

  const isUpToDate = data !== null && data.summary.year === year && (opened ? data.profile.id === opened : !isJoint(data.profile))
  // Only the first period with an entry, and those before it, open with what was there at the beginning
  const isBeginning = data && !data.years.some((item) => item.year < year)
    && !data.entries.some((entry) => month !== null && monthOf(entry) < month)
  const profileInDialog = circle && known.profiles.find(({ id }) => id === circle.id)
  const isAlone = !people || people.length === 1
  const soon = data ? dueSoon(data.monthly) : []
  const reminders = shown ? remindersFor(data.monthly, shown.summary) : []
  const remindersOf = (payments) => (
    <Reminders
      payments={payments}
      labels={labels}
      withNames={!isAlone}
      onPay={pay}
      onAdjust={adjust}
      onAllMonths={showMonths}
    />
  )

  return (
    <motion.div className="page" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <Header
        user={user}
        profiles={known.profiles}
        profile={profile}
        period={period}
        years={years}
        view={view}
        headline={headline}
        dueCount={soon.length}
        androidApp={androidApp}
        onYear={(chosen) => {
          setYear(chosen)
          setMonth(firstShown(chosen))
          if (!hasPeriod(view)) openView('overview')
        }}
        onMonth={setMonth}
        onAdd={add}
        onNotifications={() => setBellIsOpen(true)}
        onProfile={openProfile}
        onNewProfile={() => setCircle({ action: 'create' })}
        onPeople={() => setCircle({ action: 'people', id: profile.id })}
        onMonthly={() => setMonthly({ action: 'list', month: today().slice(0, 7) })}
        onOptions={() => setOptions('password')}
        onLogout={handleLogout}
      />

      <main aria-busy={!isUpToDate}>
        {failed && (
          <div className="banner glass" role="alert">
            <p>Couldn’t load your ledger. The server may be restarting.</p>
            <button type="button" className="button" onClick={reload}>Try again</button>
          </div>
        )}
        {!data && !failed && <p className="visually-hidden" role="status">Loading your ledger…</p>}
        <Invitations
          invitations={known.invitations}
          user={user}
          onJoined={handleJoined}
          onDeclined={setKnown}
          onFailed={handleAnswerFailed}
          onSessionEnded={onSessionEnded}
        />
        {/* Each view starts at its top, also when the one before it was scrolled down */}
        <AnimatePresence mode="wait" onExitComplete={() => scrollTo(0, 0)}>
          {data && view === 'overview' && (
            <Overview
              key="overview"
              data={data}
              shown={shown}
              flow={flow}
              labels={labels}
              isPayment={isPayment}
              onMonth={setMonth}
              onAdd={add}
              onEdit={edit}
              onDelete={remove}
              onPay={pay}
              onAdjust={adjust}
              onAllMonths={showMonths}
              onSpending={openSpending}
              onLedger={openLedger}
              brokers={brokers}
              mine={mine}
              onRefresh={() => brokers.ask()}
              onConnect={() => setOptions('investments')}
              together={together}
              onShare={(isIn) => share('contributions', isIn)}
              profile={profile}
              isAlone={isAlone}
              onPeople={() => setCircle({ action: 'people', id: profile.id })}
            >
              {remindersOf(timeOf(shown.summary) === 'ahead' ? [] : reminders) /* what is ahead stands in the card Where it went */}
            </Overview>
          )}
          {data && view === 'spending' && (
            <Spending
              key="spending"
              categories={data.categories}
              shown={report.shown}
              flow={report.flow}
              monthly={report.monthly}
              labels={labels}
              category={category}
              onCategory={setCategory}
              people={people}
              person={reader}
              onPerson={setPerson}
              onMonth={setMonth}
              onLedger={openLedger}
              onAdd={add}
            />
          )}
          {data && view === 'ledger' && (
            <Ledger
              key="ledger"
              categories={data.categories}
              shown={shown}
              labels={labels}
              people={people}
              filters={filters}
              onFilter={setFilters}
              openMonths={openMonths}
              onOpenMonths={setOpenMonths}
              isPayment={isPayment}
              onOpening={isBeginning ? () => setBalance({ action: 'opening', profile }) : undefined}
              onCorrect={timeOf(shown.summary) === 'now' ? () => setBalance({ action: 'correct', profile }) : undefined}
              onEdit={edit}
              onDelete={remove}
              onAdd={add}
            >
              {remindersOf(reminders)}
            </Ledger>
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
              onAdd={add}
            />
          )}
          {data && view === 'targets' && (
            <Portfolio
              key="targets"
              targets={data.targets}
              past={pastTargets}
              history={data.targetHistory}
              portfolio={portfolio}
              paces={data.pace}
              brokers={brokers}
              onRefresh={() => brokers.ask()}
              onShare={(isIn) => share('contributions', isIn)}
              onSharePace={(isIn) => share('pace', isIn)}
              profile={profile}
              isAlone={isAlone}
              onSet={(wanted) => setAim({ action: 'set', ...wanted, profile })}
              onPast={(wanted) => setAim({ action: 'past', past: wanted, profile })}
              onDeletePast={(wanted) => setAim({ action: 'deletePast', past: wanted, profile })}
              onConnect={() => setOptions('investments')}
            />
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {dialog && (
          <Modal key={dialog.action} title={DIALOG_TITLES[dialog.action](dialog.type)} onClose={closeDialog}>
            {dialog.action === 'delete' ? (
              <DeleteEntry
                profile={dialog.profile}
                entry={dialog.entry}
                title={titleOf(dialog.entry, labels)}
                onDeleted={handleDeleted}
                onCancel={closeDialog}
                onSessionEnded={onSessionEnded}
              />
            ) : (
              <EntryForm
                profile={dialog.profile}
                ledgers={dialog.ledgers}
                username={user.username}
                type={dialog.type}
                entry={dialog.entry}
                date={dialog.date ?? nearestDay(period)}
                isMonthly={dialog.isMonthly}
                categories={data?.categories ?? []}
                onProfile={(ledger) => setDialog({ ...dialog, profile: ledger })}
                onType={(type) => setDialog({ ...dialog, type })}
                onSaved={handleSaved}
                onDelete={dialog.entry && (() => setDialog({ ...dialog, action: 'delete', type: dialog.entry.type }))}
                onGone={reload}
                onCancel={closeDialog}
                onSessionEnded={onSessionEnded}
              />
            )}
          </Modal>
        )}
      </AnimatePresence>

      <MonthlyDialogs
        open={data && monthly}
        profile={profile}
        items={data?.monthly ?? []}
        labels={labels}
        withNames={!isAlone}
        onOpen={setMonthly}
        onChanged={handleMonthChanged}
        onAdd={(wanted) => {
          setMonthly(null)
          start({ isMonthly: true, date: nearestDay(periodOf(wanted)) })
        }}
        onSessionEnded={onSessionEnded}
      />

      <AnimatePresence>
        {data && balance && (
          <Modal title={balance.action === 'opening' ? 'Opening balance' : 'Correct balance'} onClose={() => setBalance(null)}>
            {balance.action === 'opening' ? (
              <OpeningForm
                profile={balance.profile}
                opening={data.summary.startingBalance}
                onSaved={handleBalanceSaved}
                onCancel={() => setBalance(null)}
                onSessionEnded={onSessionEnded}
              />
            ) : (
              <CorrectForm
                profile={balance.profile}
                inHand={cashToday(data)}
                opening={data.summary.startingBalance}
                onSaved={handleBalanceSaved}
                onCancel={() => setBalance(null)}
                onSessionEnded={onSessionEnded}
              />
            )}
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {aim && (
          <Modal key={aim.action} title={AIM_TITLES[aim.action](aim)} onClose={() => setAim(null)}>
            {aim.action === 'set' && (
              <TargetForm {...aim} portfolio={portfolio} onSaved={handleTargetSaved} onCancel={() => setAim(null)} onSessionEnded={onSessionEnded} />
            )}
            {aim.action === 'past' && (
              <PastYearForm
                {...aim}
                taken={pastTargets.map((item) => item.year)}
                worthIn={(wanted) => worthIn(wanted, data)}
                onSaved={handleTargetSaved}
                onDelete={() => setAim({ ...aim, action: 'deletePast' })}
                onCancel={() => setAim(null)}
                onSessionEnded={onSessionEnded}
              />
            )}
            {aim.action === 'deletePast' && (
              <DeletePastYear {...aim} onDeleted={handleTargetSaved} onCancel={() => setAim(null)} onSessionEnded={onSessionEnded} />
            )}
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {circle && (circle.action === 'create' || profileInDialog) && (
          <Modal key={circle.action} title={PROFILE_TITLES[circle.action](profileInDialog, user)} onClose={() => setCircle(null)}>
            {circle.action === 'create' && (
              <NameForm onSaved={handleCreated} onCancel={() => setCircle(null)} onSessionEnded={onSessionEnded} />
            )}
            {circle.action === 'people' && (
              <People
                profile={profileInDialog}
                user={user}
                onChanged={setKnown}
                onGone={reload}
                onRename={() => setCircle({ ...circle, action: 'rename' })}
                onEnd={() => setCircle({ ...circle, action: 'end' })}
                onClose={() => setCircle(null)}
                onSessionEnded={onSessionEnded}
              />
            )}
            {circle.action === 'rename' && (
              <NameForm
                profile={profileInDialog}
                onSaved={handleRenamed}
                onCancel={() => setCircle({ ...circle, action: 'people' })}
                onSessionEnded={onSessionEnded}
              />
            )}
            {circle.action === 'end' && (
              <EndProfile
                profile={profileInDialog}
                user={user}
                onEnded={handleEnded}
                onCancel={() => setCircle({ ...circle, action: 'people' })}
                onSessionEnded={onSessionEnded}
              />
            )}
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {data && bellIsOpen && (
          <Modal title="Notifications" onClose={() => setBellIsOpen(false)}>
            <Notifications
              payments={soon}
              labels={labels}
              withNames={!isAlone}
              notifications={notifications}
              lookOnly={user.lookOnly}
              onOpen={({ item, month: due }) => {
                setBellIsOpen(false)
                setMonthly(dialogFor({ month: due, payment: item.id }))
              }}
              onClose={() => setBellIsOpen(false)}
            />
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {data && options && (
          <Modal title="Options" onClose={() => setOptions(null)}>
            <Options
              user={user}
              device={notifications.name}
              brokers={brokers.list ?? []}
              startOn={options}
              onPasswordChanged={handlePasswordChanged}
              onBroker={brokers.keep}
              onApprove={brokers.askOnReturn}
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
 * The balance of today or, in a year or month that is not the current one, the one at its end. It is given to the paisa, unlike
 * the amounts in the other headlines.
 */
function headlineOfLedger({ summary, entries }, { after }) {
  const isNow = timeOf(summary) === 'now'
  const balance = isNow ? cashToday({ summary, entries }) : after
  const when = isNow ? (entries.some(({ date }) => date > today()) ? ' today' : '') : ` after ${fullNameOf(summary)}`
  return { amount: Math.abs(balance), words: `${balance < 0 ? 'short' : 'in hand'}${when}.` }
}

/**
 * What the year or month on screen comes down to, in one line: an amount, if there is one to show, and the words after
 * it. With a person, it is only about what they did.
 */
function headlineFor(view, period, { cameIn, spent, kept, count, before }, person) {
  const time = timeOf(period)
  const name = fullNameOf(period)
  const unit = period.month ? 'month' : 'year'
  const by = person ? ` by ${person}` : ''
  if (count === 0) {
    if (time === 'ahead') return { amount: null, words: `${name} is still to come.` }
    return { amount: null, words: time === 'now' ? `Nothing recorded${by} this ${unit} yet.` : `Nothing recorded${by} in ${name}.` }
  }
  const when = time === 'now' ? `this ${unit}.` : `in ${name}.`
  if (view === 'spending' || cameIn === 0) return { amount: Math.round(spent), words: `spent${by} ${when}` }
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
