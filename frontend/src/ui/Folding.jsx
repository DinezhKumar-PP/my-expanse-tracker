import { motion } from 'motion/react'
import { SOFT } from './motion.js'

/** Something that is not always there. In an AnimatePresence it unfolds, and folds up again. */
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
