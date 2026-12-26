import { motion, useInView } from 'motion/react'
import { useRef } from 'react'
import { SAMPLES } from '../brokers.js'
import AtBrokers from '../overview/Invested.jsx'
import Icon from '../ui/Icon.jsx'
import { SOFT } from '../ui/motion.js'
import Rise from './Rise.jsx'

const PROMISES = [
  'It reads what you have there, and shows it next to your ledger.',
  'It never buys, sells or moves anything.',
  'Your keys are encrypted, and never shown again.',
]

/** The money at the brokers, which the app only looks at. */
export default function Brokers() {
  const place = useRef(null)
  const isThere = useInView(place, { once: true, amount: 0.4 })
  return (
    <section className="site-part at-brokers" id="brokers" aria-labelledby="brokers-title">
      <div className="site-words">
        <Rise id="brokers-title" text="Your investments, only looked at." />
        <p className="site-text">Connect Groww, INDmoney or Dhan with a key or token of your own.</p>
        <motion.ul
          className="promises"
          initial="hidden"
          whileInView="shown"
          viewport={{ once: true, amount: 0.5 }}
          transition={{ staggerChildren: 0.14 }}
        >
          {PROMISES.map((promise) => (
            <motion.li key={promise} variants={{ hidden: { opacity: 0, x: -30 }, shown: { opacity: 1, x: 0, transition: SOFT } }}>
              <Icon name="check" />{promise}
            </motion.li>
          ))}
        </motion.ul>
      </div>
      <motion.div ref={place} className="broker-place" initial="hidden" animate={isThere ? 'shown' : 'hidden'}>
        {isThere && <AtBrokers brokers={SAMPLES} areSamples />}
      </motion.div>
    </section>
  )
}
