import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef } from 'react'
import { daysIn, dayOfYear, fullDate, money, thisYear, today, weekday } from './format.js'
import Icon from './ui/Icon.jsx'
import { SOFT, SPRING } from './ui/motion.js'
import Pills, { Thumb } from './ui/Pills.jsx'
import RollingNumber from './ui/RollingNumber.jsx'
import { VIEWS } from './views.js'

/** The date, what the year comes down to, and the way to everything else. */
export default function Header({ user, year, years, view, headline, onYear, onAdd, onOptions, onLogout }) {
  return (
    <header className="top-bar">
      <Dateline year={year} />
      <div className="controls">
        <Pills
          label="Year"
          className="years"
          options={yearsToShow(years, year).map((value) => ({ value, label: value }))}
          value={view === 'past' ? null : year}
          onChoose={onYear}
        />
        <Views view={view} onAdd={onAdd} />
        <button type="button" className="round-button add" aria-label="Add an entry" onClick={onAdd}><Icon name="plus" /></button>
        <Account user={user} onOptions={onOptions} onLogout={onLogout} />
      </div>
      <Headline {...headline} />
    </header>
  )
}

/**
 * Only this year always has a place. The ones before it are in the past data, and stand here as long as they are open.
 * The ones after it are here as soon as they have an entry.
 */
function yearsToShow(years, year) {
  const later = years.map((item) => item.year).filter((item) => item > thisYear())
  return [...new Set([year, thisYear(), ...later])].sort()
}

function Dateline({ year }) {
  const date = today()
  const left = daysIn(year) - dayOfYear(date)
  if (year !== thisYear()) {
    return <p className="dateline">{year < thisYear() ? 'Looking back at' : 'Looking ahead to'} {year}</p>
  }
  return (
    <p className="dateline">
      {weekday(date)}, {fullDate({ date })}
      <span className="tag">{left === 0 ? 'Last day of the year' : `${left} ${left === 1 ? 'day' : 'days'} left`}</span>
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
      {VIEWS.map(({ id, name }) => (
        <a key={id} href={`#${id}`} className="pill" aria-current={view === id ? 'page' : undefined}>
          {view === id && <Thumb row={row} />}
          <span><Icon name={id} />{name}</span>
        </a>
      ))}
      <button type="button" className="round-button add in-bar" aria-label="Add an entry" onClick={onAdd}><Icon name="plus" /></button>
    </nav>
  )
}

function Account({ user, onOptions, onLogout }) {
  const id = useId()
  const menu = useRef(null)

  function openOptions() {
    menu.current.hidePopover() // first, so that the focus goes back to the button once the options are closed
    onOptions()
  }

  return (
    <div className="account">
      <button type="button" className="round-button" popoverTarget={id} aria-label="Your account">
        {user.name.trim().charAt(0).toUpperCase()}
      </button>
      <div ref={menu} id={id} popover="auto" className="account-menu glass">
        <p><strong>{user.name}</strong><span>{user.email}</span></p>
        {!user.lookOnly && (
          <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={openOptions}>
            <Icon name="options" />Options
          </motion.button>
        )}
        <motion.button type="button" className="button wide" whileTap={{ scale: 0.97 }} transition={SPRING} onClick={onLogout}>
          <Icon name="logout" />Log out
        </motion.button>
      </div>
    </div>
  )
}
