import { motion, transform, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { DEMO_EMAIL } from '../auth/demo.js'
import { holdSun, moveSun } from '../scene/sky.js'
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

const DAY = 0.92
const RESTING_SUN = 0.3 // for people who asked for less motion

/** The website about the app. It is one night on the lake: scrolling makes the sun rise. */
export default function Site({ place, opening, androidApp, onDemo }) {
  const main = useRef(null)
  useSunrise(main)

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
      ref={main}
      className="site"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.22 } }}
      onClick={handleClick}
    >
      <Hero>{doors}</Hero>
      <TryIt />
      <Forgotten />
      <Sun height={0.03} />
      <Tour />
      <Moons />
      <Sun height={0.09} />
      <Ascent />
      <Sun height={0.4} />
      <Together />
      <Sun height={0.47} />
      <Brokers />
      <Sun height={0.6} />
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

/** How high the sun stands when this place on the page is in the middle of the screen. */
const Sun = ({ height }) => <i className="sun-stop" data-height={height} />

/** Between two of these places the sun is on its way. It starts at 0, and by the end of the page it is day. */
function useSunrise(page) {
  const still = useReducedMotion()
  const heightAt = useRef(() => 0)
  const { scrollY: scrolled } = useScroll()
  const read = useSpring(scrolled, { stiffness: 80, damping: 26 })
  useMotionValueEvent(read, 'change', (now) => { if (!still) holdSun(heightAt.current(now)) })

  useEffect(() => {
    if (still) return moveSun(RESTING_SUN)
    const main = page.current
    const measure = () => {
      const end = document.documentElement.scrollHeight - innerHeight
      const stops = [...main.querySelectorAll('.sun-stop')]
        .map((stop) => ({ place: stop.offsetTop - innerHeight / 2, height: Number(stop.dataset.height) }))
        .filter(({ place }) => place > 0 && place < end)
      heightAt.current = transform([0, ...stops.map(({ place }) => place), end], [0, ...stops.map(({ height }) => height), DAY])
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(main)
    measure()
    if (scrollY < 50) moveSun(0)
    return () => sizes.disconnect()
  }, [page, still])
}
