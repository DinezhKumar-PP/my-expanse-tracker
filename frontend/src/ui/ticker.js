// Everything that is drawn by hand is drawn in the same frames: about 30 a second while the
// app is calm, and as many as the screen can show while something is moving.

const CALM_MS = 25
const drawers = new Set()
let busyUntil = 0
let last = 0
let frame = 0

/** Something is moving, so draw at full speed for a while. */
export function stir(ms = 400) {
  busyUntil = Math.max(busyUntil, performance.now() + ms)
}

function tick(now) {
  frame = drawers.size > 0 ? requestAnimationFrame(tick) : 0
  const passed = now - last
  const busy = now < busyUntil
  if (!busy && passed < CALM_MS) return
  last = now
  for (const draw of drawers) draw(now, passed, busy)
}

/** Calls draw(now, passed, busy) for every frame, in milliseconds, until the returned function is called. */
export function onFrame(draw) {
  drawers.add(draw)
  frame ||= requestAnimationFrame(tick)
  return () => drawers.delete(draw)
}
