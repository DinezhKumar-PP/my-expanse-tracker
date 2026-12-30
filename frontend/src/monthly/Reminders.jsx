import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { sumOf } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import { Fold } from '../ui/Folding.jsx'
import { SPRING } from '../ui/motion.js'
import Reminder from './Reminder.jsx'
import './monthly.css'

const AT_FIRST = 3 // more of them would push everything else off a phone's screen

/** What still has to be paid or, for a period ahead, what to expect. It folds away once all is paid. See Reminder for the rest. */
export default function Reminders({ payments, labels, withNames, onPay, onAdjust, onAllMonths }) {
  const [showsAll, setShowsAll] = useState(false)
  const isAhead = payments.some(({ state }) => state === 'ahead')
  return (
    <Fold isOpen={payments.length > 0} className="reminders-fold">
      <Card className="reminders" flat aria-labelledby="reminders-heading">
        <div className="reminders-head">
          <h2 id="reminders-heading">{isAhead ? 'Estimated payments' : 'Still to pay'}</h2>
          <p className="value"><Counter value={sumOf(payments.map(({ amount }) => amount))} /></p>
          <button type="button" className="link" onClick={onAllMonths}>All months</button>
        </div>
        <ul className="reminder-list">
          <AnimatePresence initial={false} mode="popLayout">
            {(showsAll ? payments : payments.slice(0, AT_FIRST)).map((payment) => (
              <motion.li
                key={`${payment.item.id} ${payment.month}`}
                layout="position"
                initial={{ opacity: 0, y: 24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 90, scale: 0.9, transition: { duration: 0.28, ease: 'easeIn' } }}
                transition={SPRING}
              >
                <Reminder
                  payment={payment}
                  labels={labels}
                  withNames={withNames}
                  onPay={isAhead ? undefined : onPay}
                  onAdjust={onAdjust}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {payments.length > AT_FIRST && (
          <button type="button" className="link reminders-more" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Show fewer' : `Show all ${payments.length}`}
          </button>
        )}
      </Card>
    </Fold>
  )
}
