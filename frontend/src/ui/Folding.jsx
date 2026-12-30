import { motion } from 'motion/react'
import { SOFT } from './motion.js'

/** A part of a form that is not always needed. In an AnimatePresence it unfolds, and folds up again. */
export default function Folding({ children }) {
  return (
    <motion.div
      className="folding"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={SOFT}
    >
      {children}
    </motion.div>
  )
}
