import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'

/**
 * Goes through steps, over and over, while it is running. times says how many milliseconds each of them lasts. For people who
 * asked for less motion the last step stands still.
 */
export function useSteps(running, times) {
  const still = useReducedMotion()
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!running || still) return
    const timer = setTimeout(() => setStep((step + 1) % times.length), times[step])
    return () => clearTimeout(timer)
  }, [running, still, step, times])

  return still ? times.length - 1 : step
}
