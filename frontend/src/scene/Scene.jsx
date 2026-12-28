import { useEffect, useRef } from 'react'
import { tellApp } from '../android/channel.js'
import { isKeyboardUp, screenHeight } from '../android/keyboard.js'
import moonUrl from '../art/moon.webp'
import pinesUrl from '../art/pines.webp'
import afternoonUrl from '../art/range-afternoon.webp'
import eveningUrl from '../art/range-evening.webp'
import morningUrl from '../art/range-morning.webp'
import nightUrl from '../art/range-night.webp'
import { createProgram, loadTexture, noiseTexture } from '../ui/gl.js'
import { hourOf, lightAt, mixed, moonAge, moonAt, strongestAt, sunAt } from './day.js'
import lakeShader from './lake.glsl?raw'
import { lampsAt } from './lamps.js'
import { ahead, catchUp, climb, daylight, moment, prefersStillness, rings, shore, useDaylight } from './sky.js'

const MOST_PIXELS = { wide: 1.6e6, upright: 1.25e6 } // drawn a little smaller than the screen when that has more pixels
const CALM_FRAME_MS = 25  // between frames while nothing but the water moves, and while the page is scrolled, which has to stay smooth
const RING_SECONDS = 5
const LOOK_EVERY_MS = 30_000
const PAUSE_MS = 600_000     // when nobody has looked for this long, the lake shows how the time went by
const FIRST_MS = 5_400_000   // what it shows of the time before the page was opened
const RANGES = { night: ['uNight', nightUrl], morning: ['uMorning', morningUrl], afternoon: ['uAfternoon', afternoonUrl], evening: ['uEvening', eveningUrl] }

// What goes with the light: how dark the glass in front of the lake has to be, so that white text can be read on it, and the
// colour of the sky at the top of the screen, which the bar of the phone above it takes on
const GLASS = { night: 0.68, morning: 0.35, afternoon: 0.355, evening: 0.45 }
const SKY = { night: [6, 7, 19], morning: [19, 38, 80], afternoon: [22, 45, 88], evening: [34, 14, 34] }

/** The lake behind the whole app, where it is as late as it is here. Without WebGL a still picture stands in for it. */
export default function Scene() {
  const host = useRef(null)
  const light = useDaylight()
  useEffect(followLight, [])
  useEffect(() => startLake(host.current), [])
  return <div ref={host} className="scene" data-light={light} aria-hidden="true" />
}

/** Keeps everything around the lake in its light. A change touches the whole page, so there are only few steps from one to the next. */
function followLight() {
  let shown = ''
  function look() {
    const hour = hourOf(moment())
    const light = Object.fromEntries(Object.entries(lightAt(hour)).map(([part, share]) => [part, Math.round(share * 25) / 25]))
    const now = Object.values(light).join()
    if (now === shown) return
    daylight.set(strongestAt(hour))
    shown = now
    document.documentElement.style.setProperty('--glass-light', mixed(light, GLASS).toFixed(3))
    const sky = [0, 1, 2].map((at) => Math.round(Object.entries(light).reduce((sum, [name, share]) => sum + share * SKY[name][at], 0)))
    const color = `#${sky.map((part) => part.toString(16).padStart(2, '0')).join('')}`
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
    tellApp(`sky ${color}`)
  }
  look()
  const stop = ahead.on('change', look)
  const timer = setInterval(look, LOOK_EVERY_MS)
  document.addEventListener('visibilitychange', look) // timers rest while a phone shows something else
  return () => {
    stop()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', look)
  }
}

// Parts of the height of the screen. The sun looks larger when it is low, but has to fit beside the headline of a phone.
const SUN_SIZE = { night: 0.046, morning: 0.038, afternoon: 0.031, evening: 0.046 }
const MOON_SIZE = 0.036

/** From 0 for a wide window to 1 for a phone. */
const uprightness = (shape) => {
  const part = Math.min(1, Math.max(0, (1.24 - shape) / 0.4))
  return part * part * (3 - 2 * part)
}

function startLake(host) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return host.classList.add('still')
  host.append(canvas)

  const program = createProgram(gl, lakeShader)
  const pointer = { x: 0, y: 0 }
  const look = { x: 0, y: 0 }
  const still = prefersStillness()
  let textures = null
  let quality = 1
  let slowFrames = 0
  let lastDrawn = 0
  let busyUntil = 0
  let scrollingUntil = 0
  let aheadBefore = 0
  let seen = Date.now() - FIRST_MS // when somebody last looked at it
  let frame = 0
  let stopped = false
  const midnight = new Date().setHours(0, 0, 0, 0)

  // The mountains in the light of now come first. Until the others are there, they stand in for them.
  async function load() {
    const light = lightAt(hourOf(new Date()))
    const [now, later] = [true, false].map((isNeeded) => Object.keys(RANGES).filter((part) => (light[part] > 0) === isNeeded).map((part) => RANGES[part]))
    const loaded = { uNoise: noiseTexture(gl) }
    const add = async ([name, url]) => { loaded[name] = await loadTexture(gl, url) }
    await Promise.all([...now, ['uPines', pinesUrl], ['uMoonFace', moonUrl]].map(add))
    for (const [name] of later) loaded[name] = loaded[now[0][0]]
    textures = loaded
    await Promise.allSettled(later.map(add))
  }
  load().catch(() => host.classList.add('still'))

  function resize() {
    const { innerWidth, devicePixelRatio } = window
    const innerHeight = screenHeight()
    host.style.height = isKeyboardUp() ? `${innerHeight}px` : ''
    const screen = innerWidth * innerHeight * devicePixelRatio ** 2
    const most = innerWidth < innerHeight ? MOST_PIXELS.upright : MOST_PIXELS.wide
    const scale = devicePixelRatio * Math.min(1, Math.sqrt(most / screen)) * quality
    const [width, height] = [innerWidth, innerHeight].map((length) => Math.round(length * scale))
    if (width === canvas.width && height === canvas.height) return // setting them again would clear the picture
    canvas.width = width
    canvas.height = height
    lastDrawn = 0
  }

  function draw(now) {
    if (stopped) return
    frame = requestAnimationFrame(draw)
    if (!textures || !program.isReady()) return
    if (Date.now() - seen > PAUSE_MS) catchUp(Date.now() - seen)
    seen = Date.now()
    if (ahead.get() !== aheadBefore || climb.isAnimating() || rings.length > 0) busyUntil = now + 300
    aheadBefore = ahead.get()
    const wait = now - lastDrawn
    const isCalm = now > busyUntil || now < scrollingUntil
    if (isCalm && wait < CALM_FRAME_MS) return

    // A computer that can't keep up gets a softer picture instead of a slow one.
    slowFrames = wait > 34 && wait < 250 && !isCalm ? slowFrames + 1 : Math.max(0, slowFrames - 0.5)
    if (slowFrames > 12 && quality > 0.4) {
      quality *= 0.75
      slowFrames = 0
      resize()
    }

    const step = 1 - Math.exp(-Math.min(wait, 100) / 220)
    look.x += (pointer.x - look.x) * step
    look.y += (pointer.y - look.y) * step
    while (rings.length > 0 && now - rings[0].start > RING_SECONDS * 1000) rings.shift()

    const shape = innerWidth / screenHeight()
    const halfWidth = shape / 2
    const ringValues = new Float32Array(32)
    rings.forEach((ring, index) =>
      ringValues.set([ring.x * halfWidth, ring.depth, (now - ring.start) / 1000, ring.strength], index * 4))

    const shown = moment()
    const hour = hourOf(shown)
    const light = lightAt(hour)
    const upright = uprightness(shape)
    const seconds = still ? 40 : now / 1000
    const [sun, moon] = [sunAt, moonAt].map((place) => place(hour, upright, climb.get()))

    gl.viewport(0, 0, canvas.width, canvas.height)
    program.draw({
      ...textures,
      uSize: [canvas.width, canvas.height],
      uTime: seconds,
      uHours: (shown - midnight) / 3_600_000,
      uLight: [light.night, light.morning, light.afternoon, light.evening],
      uSun: [sun.x, sun.y, mixed(light, SUN_SIZE) * (1 - 0.16 * upright), sun.up],
      uMoon: [moon.x, moon.y, MOON_SIZE, moon.up],
      uPhase: moonAge(shown),
      uUpright: upright,
      uLook: [look.x, look.y],
      uShore: shore(),
      uRings: ringValues,
      uLamps: lampsAt(seconds, light, sun.up, halfWidth, shore()),
    })
    lastDrawn = now
    host.classList.add('ready')
  }

  function followPointer(event) {
    if (still || event.pointerType === 'touch') return
    pointer.x = (event.clientX / innerWidth) * 2 - 1
    pointer.y = 1 - (event.clientY / innerHeight) * 2
    busyUntil = performance.now() + 700
  }

  const noticeScrolling = () => { scrollingUntil = performance.now() + 150 }

  // Graphics memory can be taken away, for example when a laptop wakes up. Start again when it is back.
  let restarted = null
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => {
    stop()
    restarted = startLake(host)
  })

  function stop() {
    stopped = true
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', resize)
    window.removeEventListener('pointermove', followPointer)
    window.removeEventListener('scroll', noticeScrolling)
    canvas.remove()
  }

  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', followPointer)
  window.addEventListener('scroll', noticeScrolling, { passive: true })
  frame = requestAnimationFrame(draw)
  return () => {
    stop()
    restarted?.()
  }
}
