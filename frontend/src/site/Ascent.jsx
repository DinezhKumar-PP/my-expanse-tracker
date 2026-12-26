import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import { money } from '../format.js'
import { Ridge } from '../overview/Climb.jsx'
import { throwCoins } from '../ui/coins.js'
import Rise from './Rise.jsx'

const SUMMIT = 500000
const LIGHTS = 15

/** The climb from the overview. Scrolling is walking, and at the summit there are coins. */
export default function Ascent() {
  const place = useRef(null)
  const card = useRef(null)
  const hasArrived = useRef(false)
  const still = useReducedMotion()
  const [reached, setReached] = useState(0)
  const { scrollYProgress } = useScroll({ target: place, offset: ['start 0.35', 'end end'] })
  const height = useSpring(useTransform(scrollYProgress, [0.12, 0.88], [0, 1]), { stiffness: 90, damping: 24 })
  const view = useTransform(height, [0, 1], [1.32, 1])
  const amount = useTransform(height, (now) => money(Math.round((Math.max(0, now) * SUMMIT) / 1000) * 1000))

  useMotionValueEvent(height, 'change', (now) => {
    setReached(Math.max(0, Math.round(now * LIGHTS) / LIGHTS))
    if (now < 0.985 || hasArrived.current) return
    hasArrived.current = true
    const { left, top, height: side } = card.current.querySelector('.flag').getBoundingClientRect()
    throwCoins({ x: left, y: top + side, count: 60 })
  })

  return (
    <section ref={place} className="ascent" aria-labelledby="ascent-title">
      <div className="ascent-stage">
        <div ref={card} className="glass climb ascent-card">
          <motion.div className="ascent-view" style={still ? undefined : { scale: view }}>
            <Ridge height={height} reached={still ? 1 : reached} />
          </motion.div>
          <div className="ascent-words">
            <Rise id="ascent-title" text="Every rupee you keep is a step up." />
            <p className="site-text">Your cash and your investments climb together, from one round number to the next.</p>
            <motion.p className="ascent-amount">{still ? money(SUMMIT) : amount}</motion.p>
          </div>
        </div>
      </div>
    </section>
  )
}
