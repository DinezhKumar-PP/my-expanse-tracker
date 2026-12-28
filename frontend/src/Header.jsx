import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef } from 'react'
import { fullDate, money, MONTHS, thisYear, today, weekday } from './format.js'
import { daysOf, fullNameOf, timeOf } from './period.js'
import { isAwaiting, isJoint, sharedWith, titleOf } from './profiles.js'
import Icon from './ui/Icon.jsx'
import { BOUNCY, SOFT, SPRING } from './ui/motion.js'
import Pills, { Thumb } from './ui/Pills.jsx'
import RollingNumber from './ui/RollingNumber.jsx'
import { hasPeriod, VIEWS } from './views.js'

/** The date, what the month or the year on screen comes down to, and the way to everything else. */
export default function Header({
  user, profiles, profile, period, years, view, headline, dueCount, androidApp, onYear, onMonth, onAdd, onNotifications,
  onProfile, onNewProfile, onPeople, onMonthly, onOptions, onLogout,
}) {
  return (
    <header className="top-bar">
      {view === 'past' ? <p className="dateline">Past data</p> : <Dateline period={period} />}
      <div className="controls">
        <AnimatePresence initial={false}>
          {profile && isJoint(profile) && (
            <motion.button
              key="joint"
              type="button"
              className="button joint"
              title="People in this joint profile"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={SPRING}
              onClick={onPeople}
            >
              <Icon name="people" />
              <span>{titleOf(profile, profiles)}{isAwaiting(profile) && <small>{sharedWith(profile, user.username)}</small>}</span>
            </motion.button>
          )}
        </AnimatePresence>
        <Pills
          label="Year"
          className="years"
          options={yearsToShow(years, period.year).map((value) => ({ value, label: value }))}
          value={hasPeriod(view) ? period.year : null}
          onChoose={onYear}
        />
        <Views view={view} onAdd={onAdd} />
        <button type="button" className="round-button add" aria-label="Add an entry" onClick={onAdd}><Icon name="plus" /></button>
        <Bell count={dueCount} onClick={onNotifications} />
        <Account
          user={user}
          profiles={profiles}
          profile={profile}
          view={view}
          androidApp={androidApp}
          onProfile={onProfile}
          onNewProfile={onNewProfile}
          onMonthly={onMonthly}
          onOptions={onOptions}
          onLogout={onLogout}
        />
      </div>
      <Headline {...headline} />
      <AnimatePresence initial={false}>
        {hasPeriod(view) && <MonthTabs key="months" period={period} onMonth={onMonth} />}
      </AnimatePresence>
    </header>
  )
}

/**
 * Only this year always has a place. The ones before it are in the past data, and stand here as long as they are open.
 * The ones after it are here as soon as there is something in them.
 */
function yearsToShow(years, year) {
  const later = years.filter((other) => other > thisYear())
  return [...new Set([year, thisYear(), ...later])].sort()
}

/** The months of the year that is open, and all of them together. Everything below shows the one that is chosen. */
function MonthTabs({ period: { year, month }, onMonth }) {
  const months = MONTHS.map((name, index) => ({
    value: index + 1, label: name.slice(0, 3), 'aria-label': name, 'data-time': timeOf({ year, month: index + 1 }),
  }))
  return (
    <motion.div
      className="month-tabs folding"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={SOFT}
    >
      <Pills
        label="Month"
        className="months"
        options={[{ value: null, label: 'All', 'aria-label': `All of ${year}` }, ...months]}
        value={month}
        onChoose={onMonth}
      />
    </motion.div>
  )
}

function Dateline({ period }) {
  const time = timeOf(period)
  if (time !== 'now') {
    return <p className="dateline">{time === 'past' ? 'Looking back at' : 'Looking ahead to'} {fullNameOf(period)}</p>
  }
  const date = today()
  const { all, begun } = daysOf(period)
  const left = all - begun
  return (
    <p className="dateline">
      {weekday(date)}, {fullDate({ date })}
      <span className="tag">
        {left === 0 ? `Last day of the ${period.month ? 'month' : 'year'}` : `${left} ${left === 1 ? 'day' : 'days'} left`}
      </span>
    </p>
  )
}

/** The sentence at the top. Its amount rolls to the new one, and its words slide in one by one. */
function Headline({ amount, words }) {
  return (
    <h1 className="headline">
      {amount !== null && <RollingNumber text={money(amount)} />}{' '}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={words}
          className="headline-words"
          initial="hidden"
          animate="shown"
          exit={{ opacity: 0, y: '-0.4em', transition: { duration: 0.18 } }}
          transition={{ staggerChildren: 0.06 }}
        >
          {words.split(' ').map((word, index) => (
            <motion.span
              key={index}
              variants={{ hidden: { opacity: 0, y: '0.55em', rotate: 4 }, shown: { opacity: 1, y: 0, rotate: 0 } }}
              transition={SOFT}
            >
              {word}{' '}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </h1>
  )
}

/** The views. On a phone this is the bar at the bottom of the screen, with the button to add in it. */
function Views({ view, onAdd }) {
  const row = useId()
  return (
    <nav className="views pills" aria-label="Views">
      {VIEWS.map(({ id, name, shortName }) => (
        <a key={id} href={`#${id}`} className="pill" aria-current={view === id ? 'page' : undefined}>
          {view === id && <Thumb row={row} />}
          <span>
            <Icon name={id} />
            {shortName ? <><span className="view-name">{name}</span><span className="view-short-name">{shortName}</span></> : name}
          </span>
        </a>
      ))}
      <button type="button" className="round-button add in-bar" aria-label="Add an entry" onClick={onAdd}><Icon name="plus" /></button>
    </nav>
  )
}

/** The way to the notifications. The count is of the payments that have to be made about now. */
function Bell({ count, onClick }) {
  return (
    <button
      type="button"
      className="round-button bell"
      aria-label={count > 0 ? `Notifications, ${count} to pay` : 'Notifications'}
      data-rings={count > 0 || undefined}
      onClick={onClick}
    >
      <Icon name="bell" />
      <AnimatePresence>
        {count > 0 && (
          <motion.span
            className="bell-count"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={BOUNCY}
          >
            {count}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  )
}

/** Who is logged in, with a menu for what is not needed every day, such as opening another ledger. */
function Account({ user, profiles, profile, view, androidApp, onProfile, onNewProfile, onMonthly, onOptions, onLogout }) {
  const id = useId()
  const menu = useRef(null)
  const inPast = view === 'past'

  /** Closes the menu first, so that the focus goes back to its button once a dialog is closed. */
  const closing = (action) => () => {
    menu.current.hidePopover()
    action()
  }

  return (
    <div className="account">
      <button type="button" className="round-button" popoverTarget={id} aria-label="Your account" data-current={inPast || undefined}>
        {user.name.trim().charAt(0).toUpperCase()}
      </button>
      <div ref={menu} id={id} popover="auto" className="account-menu glass">
        <p><strong>{user.name}</strong><span>Username: {user.username}</span><span>{user.email}</span></p>
        {profile && profiles.length > 1 && (
          <div className="pills profile-choices" role="group" aria-label="Ledger">
            {profiles.map((item) => {
              const isOpen = item.id === profile.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className="pill"
                  aria-pressed={isOpen}
                  onClick={closing(() => { if (!isOpen) onProfile(isJoint(item) ? item.id : null) })}
                >
                  {isOpen && <span className="thumb" />}
                  <span>
                    <Icon name={isJoint(item) ? 'people' : 'person'} />
                    <span>{titleOf(item, profiles)}{isJoint(item) && <small>{sharedWith(item, user.username)}</small>}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {!user.lookOnly && (
          <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={closing(onNewProfile)}>
            <Icon name="people" />New joint profile
          </motion.button>
        )}
        <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={closing(onMonthly)}>
          <Icon name="repeat" />Monthly payments
        </motion.button>
        <motion.a
          href="#past"
          className="button wide"
          aria-current={inPast ? 'page' : undefined}
          whileTap={{ scale: 0.97 }}
          transition={SPRING}
          onClick={() => menu.current.hidePopover()}
        >
          <Icon name="past" />Past data
        </motion.a>
        {!user.lookOnly && (
          <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={closing(onOptions)}>
            <Icon name="options" />Options
          </motion.button>
        )}
        {androidApp.isOffered && (
          <motion.button
            type="button"
            className={`button wide ${androidApp.isOld ? 'warm' : ''}`}
            whileTap={{ scale: 0.97 }}
            transition={SPRING}
            onClick={closing(androidApp.open)}
          >
            <Icon name="phone" />{androidApp.isOld ? 'Update the app' : 'Android app'}
          </motion.button>
        )}
        <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={onLogout}>
          <Icon name="logout" />Log out
        </motion.button>
      </div>
    </div>
  )
}
