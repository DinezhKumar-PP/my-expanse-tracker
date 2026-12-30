import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { nameOfOpen, periodOf } from '../monthly.js'
import { nameOf, timeOf } from '../period.js'
import Counter from '../ui/Counter.jsx'
import Folding from '../ui/Folding.jsx'
import Reminder from './Reminder.jsx'
import './monthly.css'

/**
 * What comes back every month, as a part of the card Where it went: the next payment of each that is not paid yet, and below them
 * what they are going to cost in the month or the year on screen. `coming` is from comingIn, and atFirst says how many of them
 * there is room for.
 */
export default function Coming({ coming, period, labels, withNames, atFirst, onPay, onAdjust }) {
  const [showsAll, setShowsAll] = useState(false)
  const { next, month, soon, open, paid } = coming
  const words = timeOf(period) === 'ahead' && paid === 0 ? 'Estimated for' : 'Still to pay for'
  const sums = [
    paid > 0 && ['paid', `Paid for ${nameOf(period)}`, paid],
    soon > 0 && soon < open && ['soon', `${words} ${nameOf(periodOf(month))}`, soon],
    ['open', nameOfOpen(coming, period), open],
  ].filter(Boolean)

  // Another month has a list of its own, so that they only fold when something is paid
  return (
    <div className="coming">
      <ul key={`${period.year} ${period.month}`} className="reminder-list">
        <AnimatePresence initial={false}>
          {(showsAll ? next : next.slice(0, atFirst)).map((payment) => (
            <Folding key={`${payment.item.id} ${payment.month}`} as="li">
              <Reminder payment={payment} labels={labels} withNames={withNames} onPay={onPay} onAdjust={onAdjust} />
            </Folding>
          ))}
        </AnimatePresence>
      </ul>
      {next.length > atFirst && (
        <button type="button" className="link reminders-more" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? 'Show fewer' : `Show all ${next.length}`}
        </button>
      )}
      <dl className="coming-sums">
        {sums.map(([key, name, sum]) => (
          <div key={key}>
            <dt>{name}</dt>
            <dd><Counter value={sum} /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
