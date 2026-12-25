import coinUrl from '../art/income.webp'
import { prefersStillness, touchWater } from '../scene/sky.js'

const GRAVITY = 2300 // pixels per second, per second
const COLORS = ['#ffd27a', '#ffb347', '#ff8a3d', '#fff1cf', '#b7a4ff']
const random = (from, to) => from + Math.random() * (to - from)

/** Throws gold into the air from a point on the screen. Some of it lands in the lake. */
export function throwCoins({ x = innerWidth / 2, y = innerHeight * 0.55, count = 70 } = {}) {
  if (prefersStillness()) return
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  const scale = Math.min(devicePixelRatio, 2)
  canvas.className = 'coins'
  canvas.width = innerWidth * scale
  canvas.height = innerHeight * scale
  canvas.popover = 'manual' // above everything else, dialogs included
  document.body.append(canvas)
  canvas.showPopover?.()
  context.scale(scale, scale)

  const coin = new Image()
  coin.src = coinUrl
  const pieces = Array.from({ length: count }, (_, index) => ({
    x, y,
    vx: random(-620, 620), vy: random(-1500, -500),
    turn: random(0, 6), spin: random(-9, 9), flip: random(0, 6), flipSpeed: random(5, 13),
    size: index % 6 === 0 ? random(46, 78) : random(5, 12),
    isCoin: index % 6 === 0,
    color: COLORS[index % COLORS.length],
  }))
  for (let splash = 0; splash < 4; splash++) setTimeout(() => touchWater(0.8), 700 + splash * 180)

  let last = performance.now()
  requestAnimationFrame(function draw(now) {
    const step = Math.min((now - last) / 1000, 0.05)
    last = now
    context.clearRect(0, 0, innerWidth, innerHeight)
    let left = 0
    for (const piece of pieces) {
      piece.vy += GRAVITY * step
      piece.vx *= 1 - 0.9 * step
      piece.x += piece.vx * step
      piece.y += piece.vy * step
      piece.turn += piece.spin * step
      piece.flip += piece.flipSpeed * step
      if (piece.y > innerHeight + 80) continue
      left += 1
      context.save()
      context.translate(piece.x, piece.y)
      context.rotate(piece.turn)
      if (piece.isCoin) {
        context.drawImage(coin, -piece.size / 2, -piece.size / 2, piece.size, piece.size)
      } else {
        context.scale(1, Math.cos(piece.flip))
        context.fillStyle = piece.color
        context.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size * 0.66)
      }
      context.restore()
    }
    if (left > 0) requestAnimationFrame(draw)
    else canvas.remove()
  })
}
