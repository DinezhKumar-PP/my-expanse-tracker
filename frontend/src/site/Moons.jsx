import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { MONTHS } from '../format.js'
import { brightness } from '../insights.js'
import { Moon } from '../overview/MonthDial.jsx'
import Counter from '../ui/Counter.jsx'
import { BOUNCY } from '../ui/motion.js'
import Rise from './Rise.jsx'
import { KEPT } from './samples.js'

/** A year as twelve moons, which get fuller as the page is scrolled. */
export default function Moons() {
  const year = useRef(null)
  const { scrollYProgress } = useScroll({ target: year, offset: ['start 0.95', 'end 0.55'] })
  const still = useReducedMotion()
  return (
    <section className="site-part" aria-labelledby="moons-title">
      <div className="site-words">
        <Rise id="moons-title" text="Every month has its moon." />
        <p className="site-text">The more of it you kept, the fuller it is. One look tells you how the year is going.</p>
      </div>
      <svg width="0" height="0" aria-hidden="true"><clipPath id="moon-edge"><circle r="60" /></clipPath></svg>
      <ul ref={year} className="moons site-words">
        {KEPT.map((kept, index) => <Month key={index} index={index} kept={kept} waxing={scrollYProgress} still={still} />)}
      </ul>
    </section>
  )
}

function Month({ index, kept, waxing, still }) {
  const place = useRef(null)
  const isThere = useInView(place, { once: true, amount: 0.4 })
  const full = brightness({ cameIn: 100, kept })
  const lit = useTransform(waxing, (part) => (still ? full : full * Math.min(1, Math.max(0, part * 1.7 - index * 0.06))))
  const glow = useTransform(lit, (now) => now * 0.85)
  return (
    <motion.li
      ref={place}
      style={{ '--index': index, '--in-row': index % 6 }}
      initial={{ opacity: 0, scale: 0.3 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ ...BOUNCY, delay: (index % 6) * 0.06 }}
    >
      <span className="moon">
        <motion.i style={{ opacity: glow }} />
        <svg viewBox="-62 -62 124 124" aria-hidden="true">
          <g clipPath="url(#moon-edge)"><Moon lit={lit} /></g>
          <circle className="dial-edge" r="60" />
        </svg>
      </span>
      <span>{MONTHS[index].slice(0, 3)}</span>
      <strong>{isThere ? <Counter value={kept} format={(share) => `${share}%`} /> : '0%'}</strong>
    </motion.li>
  )
}
