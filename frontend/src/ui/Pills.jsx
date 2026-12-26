import { motion } from 'motion/react'
import { useId } from 'react'
import { SPRING } from './motion.js'

/** The sliding white thumb behind whichever pill is chosen. Give every pill in a row the same id. */
export function Thumb({ row }) {
  return <motion.span layoutId={row} className="thumb" transition={SPRING} />
}

/**
 * A row of choices: { value, label } and any attributes their buttons should have. None of them is chosen when value is
 * not among them.
 */
export default function Pills({ label, options, value, onChoose, className = '' }) {
  const row = useId()
  return (
    <motion.div layoutScroll className={`pills ${className}`} role="group" aria-label={label}>
      {options.map(({ value: choice, label: text, ...attributes }) => (
        <button key={choice} type="button" className="pill" aria-pressed={choice === value} onClick={() => onChoose(choice)} {...attributes}>
          {choice === value && <Thumb row={row} />}
          <span>{text}</span>
        </button>
      ))}
    </motion.div>
  )
}
