import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent } from 'react'
import Icon from './Icon.jsx'
import { SPRING } from './motion.js'

const SHOWN_MS = 5000
const SHOWN_WITH_UNDO_MS = 8000

/** What just happened, in a drop of glass at the bottom of the screen: { text, icon, undo }. */
export default function Toast({ message, onGone }) {
  const leave = useEffectEvent(onGone)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(leave, message.undo ? SHOWN_WITH_UNDO_MS : SHOWN_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <div className="toasts" role="status">
      <AnimatePresence mode="popLayout">
        {message && (
          <motion.div
            key={message.text}
            className="toast glass"
            initial={{ opacity: 0, y: 70, scale: 0.6 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.85, transition: { duration: 0.18 } }}
            transition={SPRING}
          >
            <motion.span
              className="toast-icon"
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ ...SPRING, delay: 0.12 }}
            >
              <Icon name={message.icon ?? 'check'} />
            </motion.span>
            <span>{message.text}</span>
            {message.undo && <button type="button" className="link" onClick={message.undo}><Icon name="undo" />Undo</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
