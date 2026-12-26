import { motion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'

const SHEET = {
  hidden: { opacity: 0, y: 90, scale: 0.9, rotateX: 14 },
  shown: { opacity: 1, y: 0, scale: 1, rotateX: 0, transition: { type: 'spring', stiffness: 240, damping: 23 } },
  gone: { opacity: 0, y: 50, scale: 0.94, transition: { duration: 0.18, ease: 'easeIn' } },
}
const SHADE = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: 0.3 } },
  gone: { opacity: 0, transition: { duration: 0.2 } },
}

/**
 * A native dialog, so the page behind it cannot be reached. Escape or a click beside it closes it. Put it in
 * an AnimatePresence: it leaves in its own time. The element marked data-autofocus gets the focus.
 */
export default function Modal({ title, onClose, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [opener] = useState(() => document.activeElement)
  const closesList = useRef(false) // a click beside an open list or calendar closes that, and not the dialog too

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    dialog.current.querySelector('[data-autofocus]')?.focus()
    return () => opener?.focus()
  }, [opener])

  return (
    <motion.dialog
      ref={dialog}
      className="modal"
      aria-labelledby={titleId}
      initial="hidden"
      animate="shown"
      exit="gone"
      onCancel={(event) => {
        event.preventDefault() // it would vanish at once
        onClose()
      }}
      onClose={onClose}
    >
      <motion.div
        className="modal-shade"
        variants={SHADE}
        onPointerDown={() => { closesList.current = dialog.current.querySelector(':is(:popover-open, select:open)') !== null }}
        onClick={() => closesList.current || onClose()}
      />
      <motion.div className="modal-sheet glass" variants={SHEET} style={{ transformPerspective: 1100 }}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </motion.div>
    </motion.dialog>
  )
}
