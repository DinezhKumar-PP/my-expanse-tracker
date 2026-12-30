import { motion } from 'motion/react'
import { nameOfOpen } from '../monthly.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import { Fold } from '../ui/Folding.jsx'
import { SOFT } from '../ui/motion.js'
import './spending.css'

/**
 * What a month or a year is likely to come to: all that comes back every month and is not paid yet, and that together with what
 * was spent. In the tube, the estimate is the pale part. `coming` is from comingIn. Without anything to pay, the card folds away.
 */
export default function Expected({ coming, period, spent }) {
  const [before, open] = [spent, coming.open].map(Math.round) // as in the headline, so that what can be seen adds up
  const all = before + open
  return (
    <Fold isOpen={coming.open > 0} className="expected-fold">
      <Card className="expected" flat aria-label="What to expect">
        <dl className="stats">
          <div>
            <dt data-dot="pale">{nameOfOpen(coming, period)}</dt>
            <dd><Counter value={open} /></dd>
          </div>
          {before > 0 && (
            <div>
              <dt>{coming.hasEstimates ? 'Spent + estimated' : 'Spent + still to pay'}</dt>
              <dd><Counter value={all} /></dd>
            </div>
          )}
        </dl>
        {before > 0 && (
          <span className="tube" aria-hidden="true">
            <motion.span initial={{ width: 0 }} animate={{ width: `${(before / all) * 100}%` }} transition={{ ...SOFT, delay: 0.35 }} />
            <motion.span className="tube-expected" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ ...SOFT, delay: 0.6 }} />
          </span>
        )}
      </Card>
    </Fold>
  )
}
