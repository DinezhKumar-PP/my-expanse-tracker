import { motion } from 'motion/react'
import { money, MONTHS, shortMoney, today } from '../format.js'
import { axisSteps } from './axis.js'
import Gridlines from './Gridlines.jsx'
import './spending.css'

/** A bar for each month of a year. Clicking one opens that month. */
export default function MonthBars({ year, months, color, nothing, onMonth }) {
  const highest = Math.max(...months)
  if (highest === 0) return <p className="nothing">{nothing} in {year}.</p>
  const steps = axisSteps(highest)
  const top = steps.at(-1)

  const nameOf = (index) => {
    const isThisMonth = today().startsWith(`${year}-${String(index + 1).padStart(2, '0')}`)
    return isThisMonth ? `${MONTHS[index]} so far` : MONTHS[index]
  }

  return (
    <div className="chart month-bars" style={{ '--gel': color }}>
      <Gridlines steps={steps} />
      <div className="month-columns">
        {months.map((amount, index) => (
          <button key={MONTHS[index]} type="button" aria-label={`${nameOf(index)}, ${money(amount)}. Open ${MONTHS[index]}`} onClick={() => onMonth(index + 1)}>
            <motion.span
              className="month-bar"
              initial={{ height: '0%' }}
              animate={{ height: `${(amount / top) * 100}%` }}
              transition={{ type: 'spring', stiffness: 130, damping: 14, delay: 0.3 + index * 0.035 }}
            >
              {amount === highest && <span className="month-most">{shortMoney(amount)}</span>}
              <span className="tooltip"><strong>{money(amount)}</strong>{nameOf(index)}</span>
            </motion.span>
            <span className="month-name">{MONTHS[index][0]}<span className="long">{MONTHS[index].slice(1, 3)}</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}
