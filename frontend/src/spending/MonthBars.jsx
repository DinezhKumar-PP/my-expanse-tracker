import { motion } from 'motion/react'
import { money, MONTHS, shortMoney, today } from '../format.js'
import './spending.css'

/** Round steps from zero to just above the highest month, such as 0, 20K, 40K, 60K. */
function axisSteps(highest) {
  const rough = highest / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((size) => size * power).find((size) => size >= rough)
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step)
}

/** A bar for each month. Clicking one opens that month in the ledger. */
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
    <div className="month-bars" style={{ '--gel': color }}>
      {steps.map((step) => (
        <span key={step} className="gridline" style={{ bottom: `${(step / top) * 100}%` }} aria-hidden="true">{shortMoney(step)}</span>
      ))}
      <div className="month-columns">
        {months.map((amount, index) => (
          <button key={MONTHS[index]} type="button" aria-label={`${nameOf(index)}, ${money(amount)}. Open in the ledger`} onClick={() => onMonth(index + 1)}>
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
