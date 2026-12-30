import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import { GoalPicture, LedgerPicture, ReminderPicture, WheelPicture } from './pictures.jsx'
import Rise from './Rise.jsx'

const STOPS = [
  {
    title: 'See what it went on',
    text: 'Every category has its own place on the wheel, so one look is enough. The dots show the month before.',
    Picture: WheelPicture,
  },
  {
    title: 'Read it like a passbook',
    text: 'Every entry in plain words, the newest on top, and always with what you have in hand after it.',
    Picture: LedgerPicture,
  },
  {
    title: 'Never miss the rent',
    text: 'Add what comes back every month just once. Your phone tells you three days before it is due, and again on the day.',
    Picture: ReminderPicture,
  },
  {
    title: 'Know if you will make it',
    text: 'Set a target for your investments. The ring shows how far you have come, and your average month says when you get there.',
    Picture: GoalPicture,
  },
]
const REST = 0.34 // the part of the way from one card to the next in which nothing moves, so that it can be read

/** From one card to the next with a rest at each. 1.5 is halfway between the second and the third. */
function withRests(place) {
  const card = Math.floor(place)
  const part = Math.min(1, Math.max(0, (place - card - REST) / (1 - REST)))
  return card + part * part * (3 - 2 * part)
}

/** The views of the app as sheets of glass. Scrolling lays one after the other on top. */
export default function Tour() {
  const deck = useRef(null)
  const still = useReducedMotion()
  const onScreen = useInView(deck, { margin: '-35% 0px' })
  const [current, setCurrent] = useState(0)
  const { scrollYProgress } = useScroll({ target: deck, offset: ['start start', 'end end'] })
  const place = useTransform(scrollYProgress, (part) => withRests(part * (STOPS.length - 1)))
  useMotionValueEvent(place, 'change', (now) => setCurrent(Math.round(now)))

  return (
    <section id="tour" aria-labelledby="tour-title">
      <div className="site-part tour-head site-words">
        <Rise id="tour-title" text="Numbers go in. Pictures come out." />
      </div>
      <div ref={deck} className="tour-deck" style={{ '--stops': STOPS.length }}>
        <div className="tour-stage">
          {STOPS.map((stop, index) => (
            <Stop
              key={stop.title}
              {...stop}
              index={index}
              place={place}
              still={still}
              active={onScreen && (still || current === index)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

function Stop({ title, text, Picture, index, place, still, active }) {
  const y = useTransform(place, (now) => (now < index ? `${(index - now) * 112}%` : `${(now - index) * -6}%`))
  const rotateX = useTransform(place, [index - 1, index, index + 1], [-32, 0, 16])
  const scale = useTransform(place, [index, index + 1], [1, 0.86])
  const opacity = useTransform(place, [index + 0.25, index + 0.85], [1, 0])
  const visibility = useTransform(place, (now) => (Math.abs(now - index) < 0.99 ? 'visible' : 'hidden'))
  return (
    <motion.article
      className="glass card tour-stop"
      style={still ? undefined : { y, rotateX, scale, opacity, visibility, transformPerspective: 1300 }}
    >
      <div className="tour-words">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      <div className="tour-picture"><Picture active={active} /></div>
    </motion.article>
  )
}
