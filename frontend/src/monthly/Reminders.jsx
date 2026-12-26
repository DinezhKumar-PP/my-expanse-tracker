import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { lookOf } from '../categories.js'
import { money } from '../format.js'
import { sumOf } from '../insights.js'
import { titleOf } from '../ledger.js'
import { whenOf } from '../monthly.js'
import { timeOf } from '../period.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { SOFT, SPRING } from '../ui/motion.js'
import './monthly.css'

const AT_FIRST = 3 // more of them would push everything else off a phone's screen

/**
 * What still has to be paid in the period on screen or, if that is ahead, what to expect. It folds away once all is paid.
 * onPay returns a promise, and the reminder leaves when the data without it arrives. The offer is a link below the list.
 */
export default function Reminders({ period, payments, labels, withNames, offer, onPay, onAdjust, onAllMonths }) {
  const [showsAll, setShowsAll] = useState(false)
  const [paid, setPaid] = useState([]) // those that were just marked. With new data come new items, so they only count until then.
  const isAhead = timeOf(period) === 'ahead'
  const isEmpty = payments.length === 0
  const isPaid = ({ item, month }) => paid.some((other) => other.item === item && other.month === month)

  async function pay(payment) {
    setPaid((others) => [...others, payment])
    if (!await onPay(payment)) setPaid((others) => others.filter((other) => other !== payment))
  }

  // The card is always there, because it only comes into view together with all the others
  return (
    <motion.div
      className="folding reminders-fold"
      inert={isEmpty}
      initial={false}
      animate={{ height: isEmpty ? 0 : 'auto', opacity: isEmpty ? 0 : 1 }}
      transition={SOFT}
    >
      <Card className="reminders" flat aria-labelledby="reminders-heading">
        <div className="reminders-head">
          <h2 id="reminders-heading">{isAhead ? 'Estimated payments' : 'Still to pay'}</h2>
          <p className="value"><Counter value={sumOf(payments.map(({ amount }) => amount))} /></p>
          <button type="button" className="link" onClick={onAllMonths}>All months</button>
        </div>
        <ul className="reminder-list">
          <AnimatePresence initial={false} mode="popLayout">
            {(showsAll ? payments : payments.slice(0, AT_FIRST)).map((payment) => {
              const { item, month, state, amount } = payment
              const title = titleOf(item, labels)
              return (
                <motion.li
                  key={`${item.id} ${month}`}
                  className="reminder"
                  layout="position"
                  initial={{ opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 90, scale: 0.9, transition: { duration: 0.28, ease: 'easeIn' } }}
                  transition={SPRING}
                >
                  <img src={lookOf(item.category).icon} alt="" />
                  <span className="payment-name">{title}</span>
                  <span className="reminder-line">
                    <span className="payment-amount">{money(amount)}</span>{' '}
                    <span className="payment-when" data-state={state}>{whenOf(payment)}{withNames && ` · ${item.by}`}</span>
                  </span>
                  <span className="reminder-actions">
                    <button type="button" className="button" aria-label={`Adjust ${title}`} onClick={() => onAdjust(payment)}>
                      Adjust
                    </button>
                    {!isAhead && (
                      <motion.button
                        type="button"
                        className="button warm"
                        aria-label={`Mark as paid: ${title}`}
                        disabled={isPaid(payment)}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => pay(payment)}
                      >
                        <Icon name="check" />Mark as paid
                      </motion.button>
                    )}
                  </span>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        {(offer || payments.length > AT_FIRST) && (
          <div className="reminders-foot">
            {payments.length > AT_FIRST && (
              <button type="button" className="link" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
                {showsAll ? 'Show fewer' : `Show all ${payments.length}`}
              </button>
            )}
            {offer}
          </div>
        )}
      </Card>
    </motion.div>
  )
}
