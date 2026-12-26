import { AnimatePresence, motion } from 'motion/react'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { lookOf } from '../categories.js'
import EntryButton from '../entry/EntryButton.jsx'
import { money, shortDate } from '../format.js'
import { titleOf } from '../ledger.js'
import { fullNameOf } from '../period.js'
import Card from '../ui/Card.jsx'
import EditMenu from '../ui/EditMenu.jsx'
import Icon from '../ui/Icon.jsx'
import { LINE, LINES, SOFT, SPRING } from '../ui/motion.js'

const TOP = 3
const MOST_LATEST = 9
const GAP = 2

const keyOf = (entry) => `${entry.type}-${entry.id}`

/** The largest categories and the newest entries of a month or a year, with whose they are where several people add some. */
export default function Recent({
  summary, entries, labels, withNames, isPayment, onCategory, onShowSpending, onEdit, onDelete, onAdd,
}) {
  const menuId = useId()
  const chosen = useRef(null) // the entry that the menu is for
  const box = useRef(null)
  const rows = useRef(new Map())
  const [room, setRoom] = useState(4)
  const latest = useMemo(() => entries.slice(-MOST_LATEST).reverse(), [entries])

  // Shows as many of the newest entries as there is room for. A long name takes more than one line,
  // so all of them are laid out and measured, and those that do not fit stay hidden.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      let left = contentRect.height
      setRoom(latest.filter((entry) => (left -= rows.current.get(keyOf(entry)).offsetHeight + GAP) >= 0).length)
    })
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [latest])

  function keepRow(key, row) {
    if (row) rows.current.set(key, row)
    else rows.current.delete(key)
  }

  return (
    <Card className="recent" aria-labelledby="top-heading">
      <div className="card-heading">
        <h2 id="top-heading">Where it went</h2>
        {summary.total > 0 && <button type="button" className="link" onClick={onShowSpending}>See all</button>}
      </div>
      {summary.total > 0 ? (
        <motion.ol className="top" variants={LINES}>
          {summary.categories.slice(0, TOP).map(({ category, total }) => (
            <motion.li key={category} variants={LINE} layout transition={SPRING}>
              <button type="button" className="top-category" onClick={() => onCategory(category)}>
                <img src={lookOf(category).icon} alt="" />
                <span className="top-name">{labels[category]}</span>
                <span className="top-total">{money(total)}</span>
                <span className="tube" style={{ '--gel': lookOf(category).color }}>
                  <motion.span
                    initial={{ width: 0 }}
                    animate={{ width: `${(total / summary.total) * 100}%` }}
                    transition={{ ...SOFT, delay: 0.45 }}
                  />
                </span>
              </button>
            </motion.li>
          ))}
        </motion.ol>
      ) : (
        <p className="nothing">The first expense starts this list.</p>
      )}

      <div className="card-heading">
        <h2>Latest</h2>
      </div>
      <div ref={box} className="latest-box">
        {latest.length > 0 ? (
          <motion.ul className="latest" variants={LINES}>
            <AnimatePresence initial={false} mode="popLayout">
              {latest.map((entry, index) => (
                <motion.li
                  key={keyOf(entry)}
                  ref={(row) => keepRow(keyOf(entry), row)}
                  inert={index >= room}
                  variants={LINE}
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  layout
                  transition={SPRING}
                >
                  <button type="button" className="latest-entry" onClick={() => onEdit(entry)}>
                    <img src={lookOf(entry.category).icon} alt="" />
                    <span className="latest-name">{titleOf(entry, labels)}</span>
                    <span className="latest-date">{shortDate(entry)}{withNames && ` · ${entry.by}`}</span>
                    <span className={entry.type === 'income' ? 'latest-amount came-in' : 'latest-amount'}>
                      {(entry.type === 'income' || entry.type === 'withdrawal') && '+'}{money(entry.amount)}
                    </span>
                  </button>
                  <EntryButton
                    entry={entry}
                    title={titleOf(entry, labels)}
                    isPayment={isPayment(entry)}
                    menuId={menuId}
                    onChoose={(entry) => { chosen.current = entry }}
                    onEdit={onEdit}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        ) : (
          <>
            <p className="nothing">Nothing written down for {fullNameOf(summary)} yet.</p>
            <button type="button" className="button wide" onClick={onAdd}><Icon name="plus" />Add the first entry</button>
          </>
        )}
      </div>
      <EditMenu id={menuId} chosen={chosen} onEdit={onEdit} onDelete={onDelete} />
    </Card>
  )
}
