import { motion } from 'motion/react'
import { useId, useLayoutEffect, useRef } from 'react'
import { SPRING } from './motion.js'

/** The sliding white thumb behind whichever pill is chosen. Give every pill in a row the same id. */
export function Thumb({ row }) {
  return <motion.span layoutId={row} className="thumb" transition={SPRING} />
}

/** A row of choices, of which one is always chosen. */
export default function Pills({ label, options, value, onChoose, className = '' }) {
  const row = useId()
  const list = useRef(null)

  // When there are more pills than fit, the chosen one goes to the middle. So the ones next to it are in sight too.
  useLayoutEffect(() => {
    const box = list.current
    const observer = new ResizeObserver(() => {
      const chosen = box.querySelector('[aria-pressed=true]')
      box.scrollLeft = chosen.offsetLeft - (box.clientWidth - chosen.offsetWidth) / 2
    })
    observer.observe(box) // reports the first time right away
    return () => observer.disconnect()
  }, [value, options.length])

  return (
    <motion.div ref={list} layoutScroll className={`pills ${className}`} role="group" aria-label={label}>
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
