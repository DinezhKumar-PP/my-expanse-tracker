import { motion } from 'motion/react'
import { thisYear } from '../format.js'
import { resultOf } from '../insights.js'
import { Ring, Stats } from '../overview/KeptRing.jsx'
import MonthBars from '../spending/MonthBars.jsx'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { DECK } from '../ui/motion.js'
import './past.css'

/** The years before this one, latest first. Each has a card, which opens the year in the other views. */
export default function Past({ years, onOpen, onMonth, onAdd }) {
  return (
    <motion.div className="past" variants={DECK} initial="hidden" animate="shown" exit="gone">
      {years.length === 0 && <NothingYet onAdd={onAdd} />}
      {years.map(({ year, flow, months }) => (
        <PastYear key={year} year={year} flow={flow} months={months} onOpen={() => onOpen(year)} onMonth={(month) => onMonth(year, month)} />
      ))}
    </motion.div>
  )
}

function PastYear({ year, flow, months, onOpen, onMonth }) {
  const { amount, words } = resultOf(flow)
  return (
    <Card className="past-year" aria-labelledby={`past-${year}`}>
      <div className="past-parts">
        <Ring flow={flow} />
        <div className="past-title">
          <h2 id={`past-${year}`}>{year}</h2>
          <p className="value"><Counter value={Math.round(amount)} /> {words}</p>
        </div>
        <Stats flow={flow} />
        <div className="past-months">
          <h3 className="note">Spent, month by month</h3>
          <MonthBars year={year} months={months} nothing="Nothing spent" onMonth={onMonth} />
        </div>
        <button type="button" className="button wide" onClick={onOpen}>Open {year}<Icon name="arrow" /></button>
      </div>
    </Card>
  )
}

/** For an account that starts with this year. */
function NothingYet({ onAdd }) {
  const year = thisYear()
  return (
    <Card className="past-empty" aria-labelledby="past-empty">
      <span className="past-clock"><Icon name="past" /></span>
      <h2 id="past-empty">No past years yet</h2>
      <p>On 1 January {year + 1}, {year} moves in here by itself. Entries that you add for earlier years show up here too.</p>
      <button type="button" className="button warm" onClick={onAdd}><Icon name="plus" />Add an entry</button>
    </Card>
  )
}
