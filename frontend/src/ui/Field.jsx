import { AnimatePresence, motion } from 'motion/react'
import { useId } from 'react'

/** A labelled input with its hint or error underneath. */
export default function Field({ label, error, hint, className = '', before, children, ...props }) {
  const id = useId()
  const note = error || hint
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <div className="field-box">
        {before && <span className="field-before" aria-hidden="true">{before}</span>}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          {...props}
        />
      </div>
      {children}
      <Note id={`${id}-note`} error={error} hint={hint} />
    </div>
  )
}

/** What is wrong with a field, or a hint for filling it in. An error shakes, to be noticed. */
export function Note({ id, error, hint }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {(error || hint) && (
        <motion.p
          key={error || hint}
          id={id}
          className={error ? 'error' : 'hint'}
          initial={{ opacity: 0, x: 0 }}
          animate={error ? { opacity: 1, x: [0, -7, 7, -4, 4, 0] } : { opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: error ? 0.4 : 0.15 }}
        >
          {error || hint}
        </motion.p>
      )}
    </AnimatePresence>
  )
}
