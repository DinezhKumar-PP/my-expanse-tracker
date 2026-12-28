// What the lake behind the app is doing. It goes by the clock, and any part of the app can touch its water.

import { animate, motionValue } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { screenHeight } from '../android/keyboard.js'
import { hourOf, strongestAt } from './day.js'

const HOUR = 3_600_000 // milliseconds
const MOST_RINGS = 8   // as many as lake.glsl draws

/** How many hours the lake is ahead of the clock: 0, except on the website, which lets a day pass, and while it catches up. */
export const ahead = motionValue(0)

/** How high the sun and the moon climb on a wide screen. 1 is beside the headline of the app. The words of the website need less. */
export const climb = motionValue(1)

/** The moment that the lake shows. */
export const moment = () => new Date(Date.now() + ahead.get() * HOUR)

/** In whose light the lake is: 'morning', 'afternoon', 'evening' or 'night'. The scene keeps it up to date. */
export const daylight = motionValue(strongestAt(hourOf(new Date())))
export const useDaylight = () => useSyncExternalStore((tell) => daylight.on('change', tell), () => daylight.get())

/** Rings that are still spreading on the water: { x, depth, start, strength }. The lake removes old ones. */
export const rings = []

/** How much of the screen the water takes up. */
export const shore = () => (innerWidth < screenHeight() ? 0.26 : 0.31)

export const prefersStillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Lets the hours run until it is as late as it really is. The more there are, the longer it takes. */
function runTo(end, then) {
  if (prefersStillness()) return ahead.jump(0)
  animate(ahead, end, { duration: 2 + 0.12 * Math.abs(end - ahead.get()), ease: [0.3, 0, 0.15, 1], onComplete: then })
}

/** Shows the hours that went by while nobody was looking, in a few seconds. */
export function catchUp(milliseconds) {
  if (ahead.get() !== 0) return
  ahead.jump(-((milliseconds / HOUR) % 24))
  runTo(0)
}

/** Back to the clock, on the shorter way: a day later it is as late as now, too. */
export function backToNow() {
  if (ahead.get() < 12) runTo(0)
  else runTo(24, () => ahead.jump(0))
}

/** Drops something in the lake. x goes from -1 (left) to 1 (right), depth from 0 (far shore) to 1 (near). */
export function touchWater(strength = 1, x = Math.random() * 1.6 - 0.8, depth = 0.25 + Math.random() * 0.5) {
  if (prefersStillness()) return
  rings.push({ x, depth, start: performance.now(), strength })
  if (rings.length > MOST_RINGS) rings.shift()
}
