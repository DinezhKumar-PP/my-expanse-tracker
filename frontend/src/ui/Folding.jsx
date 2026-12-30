import { motion } from 'motion/react'
import { SOFT } from './motion.js'

/** Something that is not always there. In an AnimatePresence it unfolds, and folds up again. See Fold for a card. */
export default function Folding({ as = 'div', children }) {
  const Part = motion[as]
  return (
    <Part
      className="folding"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={SOFT}
    >
      {children}
    </Part>
  )
}

/** The same for a card, which has to be there all the time, because it only comes into view together with all the others. */
export function Fold({ isOpen, className = '', children }) {
  return (
    <motion.div
      className={`folding ${className}`}
      inert={!isOpen}
      initial={false}
      animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
      transition={SOFT}
    >
      {children}
    </motion.div>
  )
}
