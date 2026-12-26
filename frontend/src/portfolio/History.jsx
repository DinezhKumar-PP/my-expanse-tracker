import { motion } from 'motion/react'
import { useState } from 'react'
import { dayAndTime, money } from '../format.js'
import { outcomeOf, percentInWords, percentOf, progressOf, storiesOf } from '../targets.js'
import Card from '../ui/Card.jsx'
import { LINE, LINES } from '../ui/motion.js'
import Verdict from './Verdict.jsx'

const LATEST = 4 // changes of a target that are always shown, next to what it was at first

/**
 * Every amount the targets were ever set to, and how the portfolio stands against it today or, when that year is over, stood
 * at its end. Nobody can edit it. Where several people can change the targets, it says who did.
 */
export default function History({ history, portfolio, past, today, withNames }) {
  const stories = storiesOf(history, today)
  return (
    <Card flat className="history" aria-labelledby="history-heading">
      <h2 id="history-heading">Audit history</h2>
      {stories.length === 0 && <p className="nothing">Nothing yet. When you set, change or remove a target, it is written down here.</p>}
      {stories.length > 0 && (
        <>
          <p className="note">How you stand today against every target you set{past.length > 0 && ', and how the past years ended'}.</p>
          <div className="audit-scroll">
            <table className="audit" aria-labelledby="history-heading">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col" className="change">Change</th>
                  <th scope="col" className="amount">Target</th>
                  <th scope="col" className="amount">Reached</th>
                  <th scope="col">Verdict</th>
                </tr>
              </thead>
              {stories.map((story) => (
                <Story
                  key={story.id}
                  story={story}
                  portfolio={portfolio}
                  result={story.isRemoved ? undefined : past.find(({ year }) => year === story.year)}
                  today={today}
                  withNames={withNames}
                />
              ))}
            </table>
          </div>
        </>
      )}
    </Card>
  )
}

/** One target, with what it is now at the top and what it was at first at the bottom. result: the year, once it is over */
function Story({ story: { year, lines, counts, isRemoved }, portfolio: { worth, pace }, result, today, withNames }) {
  const [all, setAll] = useState(false)
  const between = all ? 0 : lines.length - LATEST - 1
  const standing = ({ newYear, newAmount }) => {
    if (counts) return progressOf({ year: newYear, amount: newAmount }, worth, pace, today)
    return result ? outcomeOf(newAmount, result.worth) : {}
  }
  const row = (line) => <Row key={line.id} line={line} year={year} standing={standing(line)} withNames={withNames} />
  return (
    <motion.tbody variants={LINES}>
      <motion.tr variants={LINE}>
        <th colSpan={5} scope="rowgroup" className="audit-target">
          {year === today.year ? 'This year' : year > today.year ? 'Future year' : 'Past year'} <strong>{year}</strong>{isRemoved && ', removed'}
        </th>
      </motion.tr>
      {between > 0 ? lines.slice(0, LATEST).map(row) : lines.map(row)}
      {between > 0 && (
        <tr>
          <td colSpan={5} className="audit-more">
            <button type="button" className="link" onClick={() => setAll(true)}>Show {between} more</button>
          </td>
        </tr>
      )}
      {between > 0 && row(lines.at(-1))}
    </motion.tbody>
  )
}

/** On a phone, what changed has no column of its own and stands below the amount (see portfolio.css). */
function Row({ line, year, standing: { share, verdict }, withNames }) {
  const { day, time } = dayAndTime(line.changedAt)
  const { newAmount } = line
  const change = withNames ? `${changeOf(line, year)} by ${line.by}` : changeOf(line, year)
  return (
    <motion.tr variants={LINE}>
      <td><time dateTime={line.changedAt}>{day} <span className="audit-time">{time}</span></time></td>
      <td className="change">{change}</td>
      <td className="amount">
        <strong>{newAmount === null ? '–' : money(newAmount)}</strong>
        <span className="change-below">{change}</span>
      </td>
      <td className="amount">{share !== undefined && percentInWords(percentOf(share))}</td>
      <td><Verdict>{verdict}</Verdict></td>
    </motion.tr>
  )
}

/** The year is only said where it is not the one that the target is for now. */
function changeOf({ status, oldYear, newYear }, year) {
  if (status === 'REMOVED') return 'Removed'
  if (status === 'ADDED') return newYear === year ? 'Initial target' : `Initial target for ${newYear}`
  return oldYear === newYear ? 'Changed' : `Moved to ${newYear}`
}
