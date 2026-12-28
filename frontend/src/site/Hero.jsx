import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { Fragment, useEffect, useRef } from 'react'
import { LiquidRing } from '../overview/KeptRing.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { SOFT } from '../ui/motion.js'
import { dropCoin } from './coins.js'
import Orbit from './Orbit.jsx'

const KEPT = 38 // percent
const COIN_EVERY_MS = 2600

/** The first screen. Scrolling flies through the ring of glass, past the things that circle around it. */
export default function Hero({ children }) {
  const place = useRef(null)
  const still = useReducedMotion()
  const onScreen = useInView(place, { amount: 0.2 })
  const { scrollYProgress: passed } = useScroll({ target: place, offset: ['start start', 'end end'] })
  const wordsUp = useTransform(passed, [0, 0.5], [0, -170])
  const words = useTransform(passed, [0.02, 0.42], [1, 0])
  const size = useTransform(passed, (part) => 1 + 8 * part ** 2.6)
  const ring = useTransform(passed, [0.68, 0.97], [1, 0])

  useEffect(() => {
    if (!onScreen) return
    const timer = setInterval(() => document.hidden || dropCoin(), COIN_EVERY_MS)
    return () => clearInterval(timer)
  }, [onScreen])

  return (
    <section ref={place} className="hero" aria-labelledby="hero-title">
      <div className="hero-stage">
        <motion.div className="hero-words site-words" style={still ? undefined : { y: wordsUp, opacity: words }}>
          <Title />
          <motion.p
            className="site-text"
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SOFT, delay: 0.75 }}
          >
            Write down what you earn, spend and put away. See where it went, what you kept, and how far you have come.
          </motion.p>
          {children}
        </motion.div>
        <Orbit passing={still ? undefined : passed} className="hero-orbit">
          <motion.div className="hero-ring" style={still ? undefined : { scale: size, opacity: ring, x: '-50%', y: '-50%' }}>
            <LiquidRing fill={KEPT / 100} green={0.3}>
              <p className="hero-kept"><Counter value={KEPT} format={(share) => `${share}%`} /><span>kept</span></p>
            </LiquidRing>
          </motion.div>
        </Orbit>
        <motion.p className="hero-hint" style={still ? undefined : { opacity: words }} aria-hidden="true">
          Scroll, and a day goes by<Icon name="arrow" />
        </motion.p>
      </div>
    </section>
  )
}

/** Its words come up out of the water, and the last one keeps moving like it. */
function Title() {
  const words = ['Every', 'rupee', 'makes', 'a']
  const come = (index) => ({
    initial: { opacity: 0, y: '0.7em', rotate: 6 },
    animate: { opacity: 1, y: 0, rotate: 0 },
    transition: { ...SOFT, delay: 0.25 + index * 0.08 },
  })
  return (
    <h1 id="hero-title" className="hero-title">
      <span className="visually-hidden">Every rupee makes a ripple.</span>
      <span aria-hidden="true">
        {words.map((word, index) => <Fragment key={word}><motion.span {...come(index)}>{word}</motion.span>{' '}</Fragment>)}
        <motion.span className="hero-ripple" {...come(words.length)}>
          {[...'ripple.'].map((letter, index) => (
            <span key={index} style={{ animationDelay: `${index * 0.13}s` }}>{letter}</span>
          ))}
        </motion.span>
      </span>
    </h1>
  )
}
