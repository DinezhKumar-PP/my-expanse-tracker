// The state of the lake behind the app. Any part of the app can move the sun or touch the water.

import { animate, motionValue } from 'motion/react'

/** How high the sun stands: 0 is night, about 0.4 is sunrise, 1 is full day. */
export const sun = motionValue(0)

/** Rings that are still spreading on the water: { x, depth, start, strength }. The lake removes old ones. */
export const rings = []

const MOST_RINGS = 8 // as many as lake.glsl draws

/** How much of the screen the water takes up. */
export const shore = () => (innerWidth < innerHeight ? 0.26 : 0.31)

export const prefersStillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let glassLight = ''

/** The brighter the lake, the darker the glass in front of it has to be. A change touches the whole page, so only when there is one. */
function shadeGlass(height) {
  const light = (0.7 - 0.24 * Math.min(1, height / 0.5)).toFixed(2)
  if (light !== glassLight) document.documentElement.style.setProperty('--glass-light', light)
  glassLight = light
}

/** Moves the sun to a height, slowly enough to watch. */
export function moveSun(height) {
  shadeGlass(height)
  const distance = Math.abs(height - sun.get())
  if (prefersStillness()) sun.jump(height)
  else if (distance > 0.001) animate(sun, height, { duration: 1.4 + 2.6 * distance, ease: [0.3, 0, 0.15, 1] })
}

/** Puts the sun where something that moves already wants it, such as a page that is being scrolled. */
export function holdSun(height) {
  shadeGlass(Math.round(height * 25) / 25) // in few steps
  sun.jump(height)
}

/** Drops something in the lake. x goes from -1 (left) to 1 (right), depth from 0 (far shore) to 1 (near). */
export function touchWater(strength = 1, x = Math.random() * 1.6 - 0.8, depth = 0.25 + Math.random() * 0.5) {
  if (prefersStillness()) return
  rings.push({ x, depth, start: performance.now(), strength })
  if (rings.length > MOST_RINGS) rings.shift()
}
