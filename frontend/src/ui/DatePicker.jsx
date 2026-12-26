import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { addDays, addMonths, dayOfWeek, WEEKDAYS, weeksOf } from '../calendar.js'
import { fullDate, MONTHS, shortDate, today, weekday } from '../format.js'
import { Note } from './Field.jsx'
import Icon from './Icon.jsx'
import { SOFT, SPRING } from './motion.js'
import { Thumb } from './Pills.jsx'
import './date-picker.css'

const EARLIEST = '2000-01-01'
const LATEST = '2100-12-31'
const PAUSE_MS = 220 // after a choice, long enough to see it

// Where the keys lead from a date, among the days of a month and among the months of a year.
const DAY_KEYS = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  Home: (date) => addDays(date, -dayOfWeek(date)),
  End: (date) => addDays(date, 6 - dayOfWeek(date)),
  PageUp: (date, shift) => addMonths(date, shift ? -12 : -1),
  PageDown: (date, shift) => addMonths(date, shift ? 12 : 1),
}
const MONTH_KEYS = {
  ArrowLeft: (date) => addMonths(date, -1),
  ArrowRight: (date) => addMonths(date, 1),
  ArrowUp: (date) => addMonths(date, -3),
  ArrowDown: (date) => addMonths(date, 3),
  PageUp: (date) => addMonths(date, -12),
  PageDown: (date) => addMonths(date, 12),
}

// A new month slides in from the side it lies on. Between days and months the calendar zooms.
const PANEL = {
  enter: ({ x = 0, scale = 1 }) => ({ opacity: 0, x: `${x * 55}%`, scale }),
  rest: { opacity: 1, x: 0, scale: 1, transition: { ...SOFT, opacity: { duration: 0.2 } } },
  leave: ({ x = 0, scale = 1 }) => ({ opacity: 0, x: `${x * -55}%`, scale: 1 / scale, transition: { duration: 0.2 } }),
}

/** A form field that opens a calendar. */
export default function DatePicker({ label, value, onChange, error }) {
  return (
    <CalendarField
      label={label}
      words={inWords(value)}
      title="Choose a date"
      error={error}
      calendar={{ value, onChoose: onChange, shortcuts: { Today: today(), Yesterday: addDays(today(), -1) } }}
    />
  )
}

/** The same for a month such as "2027-06", from the first one on. It can also be null, and none is what that is called. */
export function MonthPicker({ label, value, none, first, onChange, error }) {
  return (
    <CalendarField
      label={label}
      words={value ? `${nameOfMonth(value)} ${value.slice(0, 4)}` : none}
      title="Choose a month"
      error={error}
      calendar={{
        value: value && `${value}-01`,
        first: `${first}-01`,
        onlyMonths: true,
        shortcuts: { [none]: null },
        onChoose: (date) => onChange(date && date.slice(0, 7)),
      }}
    />
  )
}

function CalendarField({ label, words, title, error, calendar }) {
  const id = useId()
  const sheet = useRef(null)
  const [openings, setOpenings] = useState(0) // the calendar starts afresh every time it opens

  function choose(date) {
    calendar.onChoose(date)
    setTimeout(() => sheet.current?.hidePopover(), PAUSE_MS)
  }

  return (
    <div className="field">
      <label id={`${id}-label`} htmlFor={id}>{label}</label>
      <button
        id={id}
        type="button"
        className="date-button"
        popoverTarget={`${id}-calendar`}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={error ? `${id}-note` : undefined}
        data-invalid={error ? true : undefined}
      >
        <Icon name="calendar" />
        <span id={`${id}-value`} className="date-words">
          <Rolling text={words} />
        </span>
      </button>

      <div
        ref={sheet}
        id={`${id}-calendar`}
        className="calendar glass"
        popover="auto"
        role="dialog"
        aria-label={title}
        onBeforeToggle={(event) => event.newState === 'open' && setOpenings(openings + 1)}
        onToggle={(event) => event.newState === 'open' && sheet.current.querySelector('[tabindex="0"]').focus()}
      >
        {openings > 0 && <Calendar key={openings} {...calendar} onChoose={choose} />}
      </div>
      <Note id={`${id}-note`} error={error} />
    </div>
  )
}

/** Nothing before the first date can be chosen. With onlyMonths, a month is given as its first day. */
function Calendar({ value, first = EARLIEST, onlyMonths = false, shortcuts, onChoose }) {
  const titleId = useId()
  const [cursor, setCursor] = useState(value ?? first) // the day the keyboard is on. Its month is the one shown.
  const [zoomedOut, setZoomedOut] = useState(onlyMonths) // showing the months of a year, not the days of a month
  const [from, setFrom] = useState({}) // where the next panel comes from
  const frame = useRef(null)
  const follow = useRef(false) // whether the focus goes along with the cursor

  const month = cursor.slice(0, 7)
  const year = cursor.slice(0, 4)
  const title = zoomedOut ? year : `${nameOfMonth(cursor)} ${year}`

  function go(date) {
    const next = date < first ? first : date > LATEST ? LATEST : date
    follow.current = frame.current.contains(document.activeElement)
    setFrom({ x: next < cursor ? -1 : 1 })
    setCursor(next)
  }

  function zoom(out) {
    follow.current = true
    setFrom({ scale: out ? 1.35 : 0.7 })
    setZoomedOut(out)
  }

  const turn = (direction) => go(addMonths(cursor, zoomedOut ? direction * 12 : direction))

  function press(event) {
    const keys = zoomedOut ? MONTH_KEYS : DAY_KEYS
    if (!keys[event.key]) return
    event.preventDefault()
    go(keys[event.key](cursor, event.shiftKey))
  }

  function swipe(event, { offset }) {
    if (Math.abs(offset.x) > 45 && Math.abs(offset.x) > Math.abs(offset.y)) turn(offset.x < 0 ? 1 : -1)
  }

  return (
    <>
      <div className="calendar-head">
        <button
          type="button"
          className="calendar-title"
          disabled={onlyMonths}
          aria-expanded={onlyMonths ? undefined : zoomedOut}
          onClick={() => zoom(!zoomedOut)}
        >
          <span id={titleId} aria-live="polite"><Rolling text={title} down={from.x < 0} /></span>
          {!onlyMonths && (
            <motion.span className="calendar-turn" animate={{ rotate: zoomedOut ? -90 : 90 }} transition={SPRING}><Icon name="chevron" /></motion.span>
          )}
        </button>
        <button type="button" className="round-button" aria-label={zoomedOut ? 'Previous year' : 'Previous month'} onClick={() => turn(-1)}>
          <span className="calendar-back"><Icon name="chevron" /></span>
        </button>
        <button type="button" className="round-button" aria-label={zoomedOut ? 'Next year' : 'Next month'} onClick={() => turn(1)}>
          <Icon name="chevron" />
        </button>
      </div>

      <motion.div ref={frame} className="calendar-window" onPanEnd={swipe} onKeyDown={press}>
        <div className="calendar-weekdays" aria-hidden="true" data-hidden={zoomedOut || undefined}>
          {WEEKDAYS.map((name) => <span key={name}>{name.slice(0, 3)}</span>)}
        </div>
        <AnimatePresence initial={false} custom={from}>
          <Panel key={zoomedOut ? year : month} from={from}>
            {zoomedOut
              ? (
                <Months
                  cursor={cursor}
                  value={value}
                  first={first}
                  follow={follow}
                  onOpen={(date) => {
                    setCursor(date)
                    if (onlyMonths) onChoose(date)
                    else zoom(false)
                  }}
                />
              )
              : <Days cursor={cursor} value={value} follow={follow} titleId={titleId} onChoose={onChoose} />}
          </Panel>
        </AnimatePresence>
      </motion.div>

      <div className="calendar-shortcuts">
        {Object.entries(shortcuts).map(([name, date]) => (
          <button key={name} type="button" className="button" onClick={() => onChoose(date)}>{name}</button>
        ))}
      </div>
    </>
  )
}

/** A month or a year. Once it makes way for another one, it can no longer be used. */
function Panel({ from, children }) {
  const isPresent = useIsPresent()
  return (
    <motion.div
      className="calendar-panel"
      inert={!isPresent}
      custom={from}
      variants={PANEL}
      initial="enter"
      animate="rest"
      exit="leave"
    >
      {children}
    </motion.div>
  )
}

function Days({ cursor, value, follow, titleId, onChoose }) {
  const grid = useRef(null)
  const thumb = useId()
  useFocusOn(grid, cursor, follow)

  return (
    <div ref={grid} role="grid" aria-labelledby={titleId} className="calendar-days">
      {weeksOf(cursor).map((week, row) => (
        <div key={week[0]} role="row">
          {week.map((date, column) => {
            const outside = date.slice(0, 7) !== cursor.slice(0, 7)
            return (
              <button
                key={date}
                type="button"
                role="gridcell"
                className="calendar-day"
                style={{ '--order': row + column }}
                tabIndex={date === cursor ? 0 : -1}
                disabled={date < EARLIEST || date > LATEST}
                aria-label={`${weekday(date)}, ${fullDate({ date })}`}
                aria-selected={date === value}
                aria-current={date === today() ? 'date' : undefined}
                data-date={date}
                data-outside={outside || undefined}
                onClick={() => onChoose(date)}
              >
                {date === value && !outside && <Thumb row={thumb} />}
                <span>{Number(date.slice(8))}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Months({ cursor, value, first, follow, onOpen }) {
  const group = useRef(null)
  const year = cursor.slice(0, 4)
  const chosen = value?.slice(0, 7)
  useFocusOn(group, cursor, follow)

  return (
    <div ref={group} role="group" aria-label={`Months of ${year}`} className="calendar-months">
      {MONTHS.map((name, index) => {
        const date = addMonths(`${year}-01-${cursor.slice(8)}`, index)
        const month = date.slice(0, 7)
        return (
          <button
            key={name}
            type="button"
            className="pill"
            style={{ '--order': index }}
            tabIndex={month === cursor.slice(0, 7) ? 0 : -1}
            disabled={month < first.slice(0, 7)}
            aria-label={`${name} ${year}`}
            aria-pressed={month === chosen}
            aria-current={month === today().slice(0, 7) ? 'date' : undefined}
            onClick={() => onOpen(date)}
          >
            {month === chosen && <span className="thumb" />}
            <span>{name.slice(0, 3)}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Moves the focus to the one element that can be reached with Tab, when the cursor got there by keyboard. */
function useFocusOn(group, cursor, follow) {
  useEffect(() => {
    if (follow.current) group.current.querySelector('[tabindex="0"]').focus({ preventScroll: true })
  }, [group, cursor, follow])
}

/** Text that rolls away when it changes, upwards or down. */
function Rolling({ text, down = false }) {
  return (
    <AnimatePresence mode="popLayout" initial={false} custom={down}>
      <motion.span
        key={text}
        className="rolling-words"
        custom={down}
        variants={{
          enter: (fromAbove) => ({ opacity: 0, y: fromAbove ? '-70%' : '70%' }),
          rest: { opacity: 1, y: 0 },
          leave: (fromAbove) => ({ opacity: 0, y: fromAbove ? '70%' : '-70%' }),
        }}
        initial="enter"
        animate="rest"
        exit="leave"
        transition={{ ...SPRING, opacity: { duration: 0.18 } }}
      >
        {text}
      </motion.span>
    </AnimatePresence>
  )
}

const nameOfMonth = (date) => MONTHS[Number(date.slice(5, 7)) - 1]

/** "Today, 25 Dec", "Yesterday, 24 Dec" or "Fri, 18 Dec 2026" */
function inWords(date) {
  const near = { [addDays(today(), -1)]: 'Yesterday', [today()]: 'Today', [addDays(today(), 1)]: 'Tomorrow' }[date]
  return near ? `${near}, ${shortDate({ date })}` : `${weekday(date).slice(0, 3)}, ${shortDate({ date })} ${date.slice(0, 4)}`
}
