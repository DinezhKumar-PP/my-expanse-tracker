import { AnimatePresence, motion, useInView } from 'motion/react'
import { useRef } from 'react'
import { lookOf } from '../categories.js'
import { money } from '../format.js'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SOFT, SPRING } from '../ui/motion.js'
import Rise from './Rise.jsx'
import { useSteps } from './useSteps.js'

// Alone, the invitation is on its way, waiting, accepted, and then what they write down
const STEPS_MS = [1300, 1300, 1700, 1300, 1100, 1100, 1100, 3000]
const [SENT, WAITING, JOINED, FIRST] = [1, 2, 3, 4]

const ENTRIES = [
  { by: 'Priya', category: 'GROCERIES', title: 'Groceries', amount: 2340 },
  { by: 'You', category: 'BILLS', title: 'Electricity', amount: 1860 },
  { by: 'Priya', category: 'EATING_OUT', title: 'Dinner out', amount: 1450 },
]

/** Two people and the ledger they keep together, from the invitation on. */
export default function Together() {
  const card = useRef(null)
  const onScreen = useInView(card, { amount: 0.35 })
  const step = useSteps(onScreen, STEPS_MS)
  const joined = step >= JOINED

  return (
    <section className="site-part together" id="together" aria-labelledby="together-title">
      <div className="site-words">
        <Rise id="together-title" text="One home, one ledger." />
        <p className="site-text">
          Invite somebody by their username. Once they accept, you both write in the same ledger, and you see who paid for what.
          Your own ledger stays yours.
        </p>
      </div>
      <div ref={card} className="glass card together-card" data-joined={joined || undefined} aria-hidden="true">
        <div className="duo">
          <Person name="You" />
          <svg viewBox="0 0 100 4" preserveAspectRatio="none">
            <motion.path d="M0 2H100" animate={{ opacity: joined ? 0 : 1 }} />
          </svg>
          <AnimatePresence>
            {step === SENT && (
              <motion.span
                className="letter"
                initial={{ left: '18%', y: 0, scale: 0.3, opacity: 0 }}
                animate={{ left: '76%', y: [0, -46, 0], scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ duration: 1.1, ease: 'easeInOut' }}
              >
                <svg viewBox="0 0 24 24" className="icon"><path d="M3.5 6h17v12h-17Z M3.5 7l8.5 6.5L20.5 7" /></svg>
              </motion.span>
            )}
          </AnimatePresence>
          <Person name="Priya" isFaint={!joined} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={joined ? 'home' : step === WAITING ? 'waiting' : 'alone'}
            className="tag together-state"
            initial={{ opacity: 0, y: 14, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.15 } }}
            transition={SPRING}
          >
            {joined ? <><Icon name="check" />Home: you and Priya</> : step === WAITING ? 'Awaiting Priya' : 'Invite Priya'}
          </motion.p>
        </AnimatePresence>
        <ul>
          {ENTRIES.map(({ title }, index) => <li key={title} className="blank" style={{ gridRow: index + 1 }} />)}
          <AnimatePresence>
            {ENTRIES.slice(0, Math.max(0, step - FIRST + 1)).map(({ by, category, title, amount }, index) => (
              <motion.li
                key={title}
                style={{ gridRow: index + 1 }}
                initial={{ opacity: 0, x: by === 'You' ? -90 : 90, scale: 0.8 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                transition={SOFT}
              >
                <img src={lookOf(category).icon} alt="" />
                <span>{title}<small>{by === 'You' ? 'You paid' : `${by} paid`}</small></span>
                <strong>{money(amount)}</strong>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </section>
  )
}

function Person({ name, isFaint = false }) {
  return (
    <motion.span
      layout="position"
      className="duo-person"
      data-name={name}
      animate={{ opacity: isFaint ? 0.65 : 1 }}
      transition={BOUNCY}
    >
      {name[0]}<small>{name}</small>
    </motion.span>
  )
}
