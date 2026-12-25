import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { money } from '../format.js'

/** An amount that counts up or down to its new value. Screen readers only get the final one. */
export default function Counter({ value, format = money }) {
  const still = useReducedMotion()
  const amount = useMotionValue(still ? value : 0)
  const text = useTransform(amount, (now) => format(now === value ? value : Math.round(now)))

  useEffect(() => {
    const counting = animate(amount, value, { duration: still ? 0 : 1.3, ease: [0.16, 0.9, 0.25, 1] })
    return () => counting.stop()
  }, [amount, value, still])

  return (
    <span className="counter">
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="visually-hidden">{format(value)}</span>
    </span>
  )
}
