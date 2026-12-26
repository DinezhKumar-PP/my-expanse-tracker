import { motion } from 'motion/react'
import { useId } from 'react'
import { SPRING } from './motion.js'

/** The sliding white thumb behind whichever pill is chosen. Give every pill in a row the same id. */
export function Thumb({ row }) {
  return <motion.span layoutId={row} className="thumb" transition={SPRING} />
}

/** A row of choices. None of them is chosen when value is null. */
export default function Pills({ label, options, value, onChoose, className = '' }) {
  const row = useId()
  return (
    <motion.div layoutScroll className={`pills ${className}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="pill"
          aria-pressed={option.value === value}
          onClick={() => onChoose(option.value)}
        >
          {option.value === value && <Thumb row={row} />}
          <span>{option.label}</span>
        </button>
      ))}
    </motion.div>
  )
}
