import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent } from 'react'
import Icon from './Icon.jsx'
import { SPRING } from './motion.js'

const SHOWN_MS = 5000
const WITH_ACTION_MS = 9000 // long enough to read it, decide, and get there

/**
 * What just happened, in a drop of glass at the bottom of the screen: { text, icon, action }. A tap on it takes it away. The
 * action is a button for what one may want to do next: { label, onPress }. Most messages have none.
 */
export default function Toast({ message, onGone }) {
  const leave = useEffectEvent(onGone)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(leave, message.action ? WITH_ACTION_MS : SHOWN_MS)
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
            onClick={onGone}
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
            {message.action && (
              <button type="button" className="button" onClick={message.action.onPress}>{message.action.label}</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
