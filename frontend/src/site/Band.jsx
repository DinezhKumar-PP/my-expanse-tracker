import {
  motion, useAnimationFrame, useInView, useMotionValue, useReducedMotion, useScroll, useTransform, useVelocity,
} from 'motion/react'
import { useRef } from 'react'
import { lookOf } from '../categories.js'
import { CATEGORIES } from './samples.js'

const ALSO = [
  'Search every entry', 'Past years', 'Opening balance', 'Correct your balance', 'Audit history of your targets',
  'Reminders on your phone', 'Savings and SIPs', 'Month by month', 'Several ledgers',
]
const PIXELS_A_SECOND = 46

/** Two ribbons with everything else, which run faster while the page is scrolled. */
export default function Band() {
  return (
    <section className="bands" aria-label="What else is in it">
      <Ribbon direction={-1}>
        {CATEGORIES.map(({ code, label }) => <li key={code}><img src={lookOf(code).icon} alt="" />{label}</li>)}
      </Ribbon>
      <Ribbon direction={1}>
        {ALSO.map((name) => <li key={name}>{name}</li>)}
      </Ribbon>
    </section>
  )
}

function Ribbon({ direction, children }) {
  const row = useRef(null)
  const onScreen = useInView(row)
  const still = useReducedMotion()
  const speed = useVelocity(useScroll().scrollY)
  const moved = useMotionValue(0) // in parts of one of the two equal halves
  const x = useTransform(moved, (part) => `${-50 * (((part % 1) + 1) % 1)}%`)

  useAnimationFrame((_, passed) => {
    if (!onScreen || still) return
    const faster = 1 + Math.min(9, Math.abs(speed.get()) / 160)
    moved.set(moved.get() - (direction * PIXELS_A_SECOND * faster * Math.min(50, passed)) / 1000 / (row.current.scrollWidth / 2))
  })

  return (
    <motion.div ref={row} className="band" style={{ x }}>
      <ul>{children}</ul>
      <ul aria-hidden="true">{children}</ul>
    </motion.div>
  )
}
