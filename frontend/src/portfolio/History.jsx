import { motion } from 'motion/react'
import { useState } from 'react'
import { dayAndTime, money } from '../format.js'
import Card from '../ui/Card.jsx'
import { LINE, LINES } from '../ui/motion.js'

const STATUSES = { ADDED: 'Added', CHANGED: 'Changed', REMOVED: 'Removed' }
const AT_FIRST = 6 // lines, until someone asks for all of them

/** What happened to the targets, the latest first. Nobody can edit it. */
export default function History({ lines }) {
  const [all, setAll] = useState(false)
  return (
    <Card flat className="history" aria-labelledby="history-heading">
      <div className="card-heading">
        <h2 id="history-heading">Audit history</h2>
        {lines.length > 0 && <p className="note">{lines.length} {lines.length === 1 ? 'change' : 'changes'}</p>}
      </div>
      {lines.length === 0 && <p className="nothing">Nothing yet. When you set, change or remove a target, it is written down here.</p>}
      {lines.length > 0 && (
        <div className="audit-scroll">
          <table className="audit" aria-labelledby="history-heading">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Year</th>
                <th scope="col">Status</th>
                <th scope="col" className="amount old">Old target</th>
                <th scope="col" className="amount">New target</th>
              </tr>
            </thead>
            <motion.tbody variants={LINES}>
              {(all ? lines : lines.slice(0, AT_FIRST)).map((line) => <Line key={line.id} line={line} />)}
            </motion.tbody>
          </table>
        </div>
      )}
      {lines.length > AT_FIRST && (
        <button type="button" className="button wide" onClick={() => setAll(!all)}>
          {all ? 'Show only the latest' : `Show all ${lines.length} changes`}
        </button>
      )}
    </Card>
  )
}

/** On a phone, the old amount has no column of its own and stands below the new one (see portfolio.css). */
function Line({ line: { changedAt, status, oldYear, oldAmount, newYear, newAmount } }) {
  const { day, time } = dayAndTime(changedAt)
  return (
    <motion.tr variants={LINE}>
      <td><time dateTime={changedAt}>{day} <span className="audit-time">{time}</span></time></td>
      <td>
        {newYear ?? oldYear}
        {status === 'CHANGED' && oldYear !== newYear && <span className="was">was {oldYear}</span>}
      </td>
      <td><span className="tag audit-status" data-status={status}>{STATUSES[status]}</span></td>
      <td className="amount old">{moneyOrNone(oldAmount)}</td>
      <td className="amount">
        {moneyOrNone(newAmount)}
        {oldAmount !== null && <span className="was old-below">was {money(oldAmount)}</span>}
      </td>
    </motion.tr>
  )
}

const moneyOrNone = (amount) => (amount === null ? '–' : money(amount))
