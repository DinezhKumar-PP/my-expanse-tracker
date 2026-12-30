import { motion } from 'motion/react'
import { spentBy, sumOf } from '../insights.js'
import { colorOf } from '../profiles.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { LINE, LINES, SOFT, SPRING } from '../ui/motion.js'

/**
 * What everyone in a joint profile spent in a month or a year. Each name opens the report on that person. Those who have not
 * accepted their invitation yet are still awaited.
 */
export default function WhoSpent({ profile, entries, people, awaited, onOpen, onPeople }) {
  const shares = spentBy(entries, people)
  const total = sumOf(shares.map(({ spent }) => spent))
  return (
    <Card className="who" aria-labelledby="who-heading">
      <h2 id="who-heading">Who spent what</h2>
      <motion.ol className="shares" variants={LINES}>
        {shares.map(({ name, spent }) => (
          <motion.li key={name} variants={LINE} layout transition={SPRING}>
            <button type="button" className="share" onClick={() => onOpen(name)}>
              <span className="share-name">{name}</span>
              <span className="share-amount"><Counter value={Math.round(spent)} /></span>
              <span className="tube" style={{ '--gel': colorOf(profile, name) }}>
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: total > 0 ? `${(spent / total) * 100}%` : 0, opacity: spent > 0 ? 1 : 0 }}
                  transition={{ ...SOFT, delay: 0.45 }}
                />
              </span>
            </button>
          </motion.li>
        ))}
        {awaited.map((name) => (
          <motion.li key={name} variants={LINE} layout transition={SPRING}>
            <button type="button" className="share awaited" onClick={onPeople}>
              <span className="share-name">{name}</span>
              <span className="share-amount">Awaiting</span>
              <span className="tube" />
            </button>
          </motion.li>
        ))}
      </motion.ol>
      {people.length + awaited.length === 1 && (
        <button type="button" className="button wide" onClick={onPeople}><Icon name="plus" />Invite someone</button>
      )}
    </Card>
  )
}
