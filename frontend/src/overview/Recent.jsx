import { AnimatePresence, motion } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import { INCOME } from '../api.js'
import { lookOf } from '../categories.js'
import { money, shortDate } from '../format.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import { LINE, LINES, SOFT, SPRING } from '../ui/motion.js'

const TOP = 3
const MOST_LATEST = 9

/** The largest categories and the newest entries. */
export default function Recent({ summary, entries, labels, onCategory, onShowSpending, onEdit, onAdd }) {
  const box = useRef(null)
  const [room, setRoom] = useState(4)
  const latest = entries.slice(-room).reverse()
  const largest = summary.categories[0]?.total

  // Shows as many of the newest entries as there is room for.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const row = box.current.querySelector('li')?.offsetHeight
      if (row) setRoom(Math.min(MOST_LATEST, Math.max(3, Math.floor(contentRect.height / (row + 2)))))
    })
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  return (
    <Card className="recent" aria-labelledby="top-heading">
      <div className="card-heading">
        <h2 id="top-heading">Where it went</h2>
        {largest > 0 && <button type="button" className="link" onClick={onShowSpending}>See all</button>}
      </div>
      {largest > 0 ? (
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
                    animate={{ width: `${(total / largest) * 100}%` }}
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
              {latest.map((entry) => (
                <motion.li
                  key={`${entry.type}-${entry.id}`}
                  variants={LINE}
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  layout
                  transition={SPRING}
                >
                  <button type="button" className="latest-entry" onClick={() => onEdit(entry)}>
                    <img src={lookOf(entry.category).icon} alt="" />
                    <span className="latest-name">{entry.description}</span>
                    <span className="latest-date">{shortDate(entry)}</span>
                    <span className={entry.category === INCOME ? 'latest-amount came-in' : 'latest-amount'}>
                      {entry.category === INCOME && '+'}{money(entry.amount)}
                    </span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        ) : (
          <>
            <p className="nothing">Nothing written down yet.</p>
            <button type="button" className="button wide" onClick={onAdd}><Icon name="plus" />Add the first entry</button>
          </>
        )}
      </div>
    </Card>
  )
}
