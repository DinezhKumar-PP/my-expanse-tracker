import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { lookOf } from '../categories.js'
import { money, shortMoney } from '../format.js'
import { LiquidRing } from '../overview/KeptRing.jsx'
import { Tumbler } from '../overview/SpentGlass.jsx'
import { prefersStillness, touchWater } from '../scene/sky.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { SPRING } from '../ui/motion.js'
import Rise from './Rise.jsx'
import { CAME_IN, THINGS } from './samples.js'

const LAST_SHOWN = 3
const FLIGHT = { duration: 0.72, times: [0, 0.5, 1] } // up, and down into the glass

/** A month to play with: whatever is pressed flies into the glass, and what is kept goes down. */
export default function TryIt() {
  const card = useRef(null)
  const glass = useRef(null)
  const count = useRef(0)
  const [flying, setFlying] = useState([]) // { key, thing, from, to }, where from and to are places on the card
  const [entries, setEntries] = useState([]) // the last one first
  const spent = entries.reduce((sum, { amount }) => sum + amount, 0)
  const kept = Math.round((1 - spent / CAME_IN) * 100)

  function buy(thing, picture) {
    const key = count.current++
    if (prefersStillness()) return land({ key, thing })
    const [box, from, to] = [card.current, picture, glass.current].map((element) => element.getBoundingClientRect())
    setFlying((list) => [...list, {
      key,
      thing,
      from: { x: from.x - box.x, y: from.y - box.y, size: from.width },
      to: { x: to.x + to.width / 2 - from.width / 2 - box.x, y: to.y + to.height * 0.24 - box.y },
    }])
  }

  function land({ key, thing }) {
    setFlying((list) => list.filter((item) => item.key !== key))
    setEntries((list) => [{ key, ...thing }, ...list])
    touchWater(0.9)
  }

  return (
    <section className="site-part" id="try" aria-labelledby="try-title">
      <div className="site-words">
        <Rise id="try-title" text="Go on, spend something." />
        <p className="site-text">{money(CAME_IN)} came in this month. Press whatever you bought.</p>
      </div>
      <Card flat ref={card} className="try" initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.15 }}>
        <div className="try-glass" ref={glass}>
          <Tumbler share={spent / CAME_IN} />
          <p className="value"><Counter value={spent} /></p>
          <p className="note">spent</p>
        </div>
        <div className="try-kept">
          <LiquidRing fill={Math.max(0, kept) / 100} green={0}>
            <p className="hero-kept"><Counter value={kept} format={(share) => `${share}%`} /><span>kept</span></p>
          </LiquidRing>
          <p className="note" role="status">{wordsFor(kept, spent)}</p>
        </div>
        <ul className="try-things">
          {THINGS.map((thing, index) => (
            <motion.li
              key={thing.name}
              initial={{ opacity: 0, scale: 0.3 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ ...SPRING, delay: 0.25 + index * 0.05 }}
            >
              <motion.button
                type="button"
                aria-label={`${thing.name}, ${money(thing.amount)}`}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.86 }}
                transition={SPRING}
                onClick={(event) => buy(thing, event.currentTarget.querySelector('img'))}
              >
                <img src={lookOf(thing.category).icon} alt="" draggable={false} />
                <span>{thing.name}</span>
                <strong>{shortMoney(thing.amount)}</strong>
              </motion.button>
            </motion.li>
          ))}
        </ul>
        <div className="try-entries">
          <ul>
            <AnimatePresence initial={false} mode="popLayout">
              {entries.slice(0, LAST_SHOWN).map(({ key, category, name, amount }) => (
                <motion.li
                  key={key}
                  layout
                  initial={{ opacity: 0, x: -40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ ...SPRING, delay: 0.14, layout: SPRING }}
                >
                  <img src={lookOf(category).icon} alt="" /><span>{name}</span><strong>-{money(amount)}</strong>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {entries.length === 0
            ? <p className="note">What you buy is written down here.</p>
            : <button type="button" className="link" onClick={() => setEntries([])}><Icon name="refresh" />Start over</button>}
        </div>
        {flying.map((flight) => (
          <motion.img
            key={flight.key}
            className="try-flying"
            src={lookOf(flight.thing.category).icon}
            alt=""
            style={{ width: flight.from.size }}
            initial={{ x: flight.from.x, y: flight.from.y }}
            animate={{
              x: [flight.from.x, (flight.from.x + flight.to.x) / 2, flight.to.x],
              y: [flight.from.y, Math.min(flight.from.y, flight.to.y) - 70, flight.to.y],
              rotate: [0, 160, 320],
              scale: [1, 1.35, 0.7],
            }}
            transition={{ ...FLIGHT, ease: 'linear', y: { ...FLIGHT, ease: ['easeOut', 'easeIn'] } }}
            onAnimationComplete={() => land(flight)}
          />
        ))}
      </Card>
    </section>
  )
}

function wordsFor(kept, spent) {
  if (spent === 0) return 'Nothing is spent yet. All of it is still yours.'
  if (kept < 0) return `That is ${money(spent - CAME_IN)} more than came in.`
  return `You keep ₹${kept} of every ₹100.`
}
