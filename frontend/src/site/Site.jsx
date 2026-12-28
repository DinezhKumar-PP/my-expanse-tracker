import { animate, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { useEffect, useLayoutEffect } from 'react'
import { DEMO_EMAIL } from '../auth/demo.js'
import { ahead, backToNow, climb } from '../scene/sky.js'
import Icon from '../ui/Icon.jsx'
import { SOFT, SPRING } from '../ui/motion.js'
import Ascent from './Ascent.jsx'
import Band from './Band.jsx'
import Brokers from './Brokers.jsx'
import { dropCoin } from './coins.js'
import Forgotten from './Forgotten.jsx'
import Hero from './Hero.jsx'
import Moons from './Moons.jsx'
import Start from './Start.jsx'
import Together from './Together.jsx'
import Tour from './Tour.jsx'
import TryIt from './TryIt.jsx'

/** The website about the app. It is a day on the lake: it begins as late as it is now, and scrolling lets the hours pass. */
export default function Site({ place, opening, androidApp, onDemo }) {
  usePassingDay()

  // Whoever comes back from the form to log in finds the page where they left it.
  useLayoutEffect(() => {
    scrollTo({ top: place.current, behavior: 'instant' })
    return () => { place.current = scrollY }
  }, [place])

  /** A press on the lake throws a coin into it. */
  function handleClick({ target, clientX, clientY }) {
    if (!target.closest('a, button, .glass')) dropCoin(clientX, clientY)
  }

  const doors = (
    <motion.div
      className="site-actions"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ ...SOFT, delay: 0.3 }}
    >
      <motion.a className="button warm" href="#register" whileTap={{ scale: 0.95 }} transition={SPRING}>
        Create an account<Icon name="arrow" />
      </motion.a>
      {DEMO_EMAIL && (
        <motion.button
          type="button"
          className="button demo"
          disabled={opening}
          whileTap={{ scale: 0.95 }}
          transition={SPRING}
          onClick={onDemo}
        >
          {opening ? 'Opening the demo…' : 'Open the demo'}
        </motion.button>
      )}
    </motion.div>
  )

  return (
    <motion.main
      className="site"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.22 } }}
      onClick={handleClick}
    >
      <Hero>{doors}</Hero>
      <TryIt />
      <Forgotten />
      <Tour />
      <Moons />
      <Ascent />
      <Together />
      <Brokers />
      <Band />
      <Start>
        {doors}
        {androidApp.isOffered && !androidApp.running && (
          <motion.button
            type="button"
            className="button start-app"
            whileTap={{ scale: 0.95 }}
            transition={SPRING}
            onClick={androidApp.open}
          >
            <Icon name="phone" />Get the Android app
          </motion.button>
        )}
      </Start>
      <footer className="site-foot">
        <p>Expense Tracker</p>
        <p>
          {androidApp.isOffered && <button type="button" className="link" onClick={androidApp.open}>Android app</button>}
          <a className="link" href="#login">Login</a>
          <a className="link" href="#register">Register</a>
        </p>
      </footer>
    </motion.main>
  )
}

/** The end of the page is a whole day after its beginning, so there it is as late as at the top. */
function usePassingDay() {
  const still = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const read = useSpring(scrollYProgress, { stiffness: 80, damping: 26, restDelta: 0.0004 })
  useMotionValueEvent(read, 'change', (part) => { if (!still) ahead.jump(part * 24) })
  useEffect(() => {
    animate(climb, 0.7, { duration: 1.6 }) // the headline is in the middle here, so there is more room below it
    return () => {
      animate(climb, 1, { duration: 1.6 })
      backToNow()
    }
  }, [])
}
