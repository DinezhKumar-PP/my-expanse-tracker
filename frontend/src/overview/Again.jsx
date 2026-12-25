import { motion } from 'motion/react'
import { lookOf } from '../categories.js'
import { money } from '../format.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import SlideButton from '../ui/SlideButton.jsx'

/** The expense that keeps coming back. This year it can be written down again with one slide. */
export default function Again({ habit, isThisYear, onRepeat, onShow, onAdd }) {
  if (!habit) {
    return (
      <Card className="again" aria-labelledby="again-heading">
        <h2 id="again-heading">Again?</h2>
        <FloatingIcon category="OTHER" />
        <p className="value">No regulars yet</p>
        <p className="note">An expense you add twice waits here</p>
        <button type="button" className="button wide" onClick={onAdd}><Icon name="plus" />Add expense</button>
      </Card>
    )
  }
  const { entry, count } = habit
  return (
    <Card className="again" aria-labelledby="again-heading">
      <h2 id="again-heading">{isThisYear ? 'Again?' : 'Most often'}</h2>
      <FloatingIcon category={entry.category} />
      <p className="value">{entry.description}</p>
      <p className="note">
        {isThisYear && `${money(entry.amount)} · `}
        <button type="button" className="link" onClick={() => onShow(entry)}>{count} times this year</button>
      </p>
      {isThisYear ? (
        <SlideButton key={entry.id} label="Slide to add today" doneLabel="Added" onSlide={() => onRepeat(entry)} />
      ) : (
        <button type="button" className="button wide" onClick={() => onShow(entry)}>Show all {count}</button>
      )}
    </Card>
  )
}

function FloatingIcon({ category }) {
  return (
    <div className="art floating">
      <motion.img
        key={category}
        src={lookOf(category).icon}
        alt=""
        draggable={false}
        initial={{ scale: 0, rotate: -40 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 11, delay: 0.25 }}
      />
      <span className="floating-shadow" />
    </div>
  )
}
