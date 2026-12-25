import { useReducedMotion, useSpring } from 'motion/react'
import { useEffect } from 'react'

/** A number that springs from start to target. For people who asked for less motion it is there at once. */
export function useGlide(target, spring, start = 0) {
  const still = useReducedMotion()
  const value = useSpring(start, spring)

  useEffect(() => {
    if (still) value.jump(target)
    else value.set(target)
  }, [value, target, still])

  return value
}
