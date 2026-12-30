import { motion } from 'motion/react'
import { useId, useRef } from 'react'
import { money } from '../format.js'
import { percentInWords, percentOf } from '../targets.js'
import Card from '../ui/Card.jsx'
import EditMenu, { Dots } from '../ui/EditMenu.jsx'
import Icon from '../ui/Icon.jsx'
import { LINE, LINES, SOFT } from '../ui/motion.js'
import Verdict from './Verdict.jsx'

/** The targets of the years that are over, and what became of them (see targets.js). */
export default function PastYears({ years, onAdd, onEdit, onDelete }) {
  const menuId = useId()
  const chosen = useRef(null) // the year that the menu is for
  return (
    <Card flat className="past-years" aria-labelledby="past-years-heading">
      <div className="past-years-head">
        <h2 id="past-years-heading">Past years</h2>
        <button type="button" className="button" onClick={onAdd}><Icon name="plus" />Add a year</button>
      </div>
      <p className="note">
        {years.length === 0
          ? 'When a year is over, its target stays here with what you reached. You can add earlier years yourself.'
          : 'What you wanted, and what your investments were worth when the year was over.'}
      </p>
      {years.length > 0 && (
        <motion.ul variants={LINES}>
          {years.map((past) => (
            <motion.li key={past.year} variants={LINE}>
              <button type="button" className="past-year-row" onClick={() => onEdit(past)}><PastYear past={past} /></button>
              <Dots menuId={menuId} title={past.year} onOpen={() => { chosen.current = past }} />
            </motion.li>
          ))}
        </motion.ul>
      )}
      <EditMenu id={menuId} chosen={chosen} onEdit={onEdit} onDelete={onDelete} />
    </Card>
  )
}

function PastYear({ past: { year, amount, worth, isFromLedger, share, verdict } }) {
  const isReached = verdict === 'Reached'
  return (
    <>
      <SmallRing share={share} isReached={isReached} />
      <span className="past-year-title"><strong>{year}</strong> <Verdict>{verdict}</Verdict></span>
      <span className="past-year-sum"><strong>{money(Math.round(worth))}</strong> of {money(amount)}</span>
      <span className="past-year-rest">
        {isReached ? `${money(Math.floor(worth - amount))} above the target` : `${money(Math.ceil(amount - worth))} short`}
        {isFromLedger && ', by your ledger'}
      </span>
    </>
  )
}

const RADIUS = 42 // in a drawing that is 100 wide

/** How much of a target was reached, once round. */
function SmallRing({ share, isReached }) {
  const percent = percentInWords(percentOf(share))
  return (
    <span className={isReached ? 'small-ring reached' : 'small-ring'} style={{ '--signs': percent.length }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} />
        <motion.circle
          cx="50"
          cy="50"
          r={RADIUS}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.min(1, Math.max(0.001, share)) }}
          transition={{ ...SOFT, delay: 0.35 }}
        />
      </svg>
      <span>{percent}</span>
    </span>
  )
}
