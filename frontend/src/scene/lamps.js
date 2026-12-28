// The lamps that float on the water after sunset. When it gets dark, they rise and are fireflies along the shore.

const LAMPS = 16 // as many as lake.glsl draws

const { sin } = Math
const mix = (from, to, part) => from + (to - from) * part
const ease = (from, to, value) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}

/** Two numbers from 0 to 1 for each lamp, which make it a little different from the others, and its place across the screen. */
const ALL = Array.from({ length: LAMPS }, (_, index) => {
  const [a, b, c] = [4, 9, 23].map((salt) => (sin(index * 127.1 + salt * 311.7) * 43758.5 + 43759) % 1)
  return { a, b, across: ((index + c) / LAMPS) * 2 - 1 }
})

/** For each lamp x, y, how bright it is, and how large. 0 stands for a firefly, which has no light trail on the water. */
export function lampsAt(seconds, { night, evening }, sunIsUp, halfWidth, shore) {
  const lit = Math.max(night, evening * (1 - sunIsUp))
  const risen = ease(0.55, 1, night)
  const values = new Float32Array(LAMPS * 4)
  if (lit <= 0) return values
  ALL.forEach(({ a, b, across }, index) => {
    const out = 0.014 + 0.125 * b * b
    const size = 0.55 + out * 9 // those further out are nearer
    const x = across * halfWidth
    const lamp = [x + 0.02 * sin(seconds * 0.1 + 6 * a), shore - out + 0.0011 * size * sin(seconds * 1.1 + 9 * a)]
    const fly = [
      x + 0.045 * sin(seconds * (0.12 + 0.2 * a) + 6 * b),
      shore + 0.012 + 0.085 * b + 0.016 * sin(seconds * (0.3 + 0.4 * b) + 9 * a),
    ]
    const flicker = 0.86 + 0.14 * sin(seconds * (3 + 4 * a) + 20 * b)
    const glow = ease(-0.35, 0.75, sin(seconds * (0.5 + 0.7 * a) + 20 * b))
    values.set([mix(lamp[0], fly[0], risen), mix(lamp[1], fly[1], risen), lit * mix(flicker, glow, risen), size * (1 - risen)], index * 4)
  })
  return values
}
