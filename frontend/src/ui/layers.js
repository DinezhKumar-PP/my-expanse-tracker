// Liquid in layers: one for each of the people in a joint profile, or a single one. The shaders of the test tubes and the rings
// paint it.

import { springValue, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { rgbOf } from './gl.js'

const MOST = 10 // the same as in the shaders
const NONE = 0.002 // lower than this, a layer is not there
const BEYOND = 2 // the last layer ends above the surface, whatever waves there are

/**
 * How high the layer of each amount is when all of them together fill a share of the glass. Both are from 0 to 1. Every layer
 * gets at least the height `least`, so that a small amount does not look like none.
 */
export function heightsOf(amounts, share, least = 0) {
  const parts = amounts.map((amount) => Math.max(0, amount))
  const whole = sum(parts)
  if (whole === 0 || !(share > 0)) return parts.map(() => 0)
  const full = Math.max(share, least * parts.filter((part) => part > 0).length)
  const heights = parts.map((part) => (part > 0 ? Math.max(least, (part / whole) * full) : 0))
  const tooMuch = sum(heights) / full
  return heights.map((height) => height / tooMuch)
}

/**
 * Layers that spring to their height. parts: [{ color, amount }], the lowest first. Gives { uniforms, speed }, which are both
 * functions: the first tells a shader how the layers are at the moment, and the second how fast they rise.
 */
export function useLayers(parts, share, spring, least) {
  const still = useReducedMotion()
  const [heights] = useState(() => Array.from({ length: MOST }, () => springValue(0, spring)))
  const painted = asManyAsFit(parts)
  const colors = painted.map(({ color }) => rgbOf(color))
  const targets = heightsOf(painted.map(({ amount }) => amount), share, least).join()

  useEffect(() => {
    const wanted = targets.split(',').map(Number)
    heights.forEach((height, index) => {
      if (still) height.jump(wanted[index] ?? 0)
      else height.set(wanted[index] ?? 0)
    })
  }, [heights, targets, still])

  function uniforms() {
    const layers = heights
      .map((height, index) => ({ height: height.get(), color: colors[index] }))
      .filter(({ height, color }) => height > NONE && color)
    const fill = sum(layers.map(({ height }) => height))
    const last = layers.at(-1)?.color ?? colors[0] ?? [0, 0, 0]
    let end = 0
    const ends = layers.map(({ height }) => (end += height) / fill)
    ends[Math.max(0, ends.length - 1)] = BEYOND
    return {
      uFill: fill,
      uEnds: Array.from({ length: MOST }, (_, index) => ends[index] ?? BEYOND),
      uColors: Array.from({ length: MOST }, (_, index) => layers[index]?.color ?? last).flat(),
    }
  }

  return { uniforms, speed: () => Math.abs(sum(heights.map((height) => height.getVelocity()))) }
}

/** The last layer holds the rest if there are too many, which takes ten people and others who have left. */
export function asManyAsFit(parts) {
  if (parts.length <= MOST) return parts
  const rest = parts.slice(MOST - 1)
  return [...parts.slice(0, MOST - 1), { ...rest.at(-1), amount: sum(rest.map(({ amount }) => Math.max(0, amount))) }]
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0)
