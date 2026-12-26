import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react'
import { useState } from 'react'
import { SPRING } from '../ui/motion.js'

const PARTS = [['try', 'Try it'], ['tour', 'What it does'], ['together', 'Together'], ['brokers', 'Investments']]

/** The name of the app and the two ways into it. A small sun on its edge shows how far down the page one is. */
export default function SiteHeader({ door, onHome }) {
  const { scrollY, scrollYProgress } = useScroll()
  const [isDown, setIsDown] = useState(false)
  const sunAt = useTransform(scrollYProgress, (part) => `${part * 100}%`)
  useMotionValueEvent(scrollY, 'change', (now) => setIsDown(now > 30))

  return (
    <motion.header
      className="site-bar"
      data-down={isDown || undefined}
      initial={{ opacity: 0, y: -30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
    >
      <a className="site-brand" href="#" onClick={onHome}>
        <img src="/favicon.svg" alt="" />
        <span>Expense <span>Tracker</span></span>
      </a>
      {!door && (
        <nav className="site-parts" aria-label="On this page">
          {PARTS.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}
        </nav>
      )}
      <nav className="site-doors" aria-label="Your account">
        <a className="button" href="#login" aria-current={door === 'login' ? 'page' : undefined}>Login</a>
        <a className="button warm" href="#register" aria-current={door === 'register' ? 'page' : undefined}>Register</a>
      </nav>
      {!door && <motion.span className="site-sun" style={{ x: sunAt }} aria-hidden="true" />}
    </motion.header>
  )
}
