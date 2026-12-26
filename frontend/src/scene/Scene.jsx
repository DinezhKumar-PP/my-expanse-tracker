import { useEffect, useRef } from 'react'
import dawnUrl from '../art/range-dawn.webp'
import dayUrl from '../art/range-day.webp'
import nightUrl from '../art/range-night.webp'
import pinesUrl from '../art/pines.webp'
import { createProgram, loadTexture, noiseTexture } from '../ui/gl.js'
import lakeShader from './lake.glsl?raw'
import { prefersStillness, rings, shore, sun } from './sky.js'

const MOST_PIXELS = 1.6e6 // drawn a little smaller than the screen when that has more pixels
const CALM_FRAME_MS = 25  // between frames while nothing but the water moves, and while the page is scrolled, which has to stay smooth
const RING_SECONDS = 5

/** The lake behind the whole app. Without WebGL a still picture stands in for it. */
export default function Scene() {
  const host = useRef(null)
  useEffect(() => startLake(host.current), [])
  return <div ref={host} className="scene" aria-hidden="true" />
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
  let sunBefore = 0
  let frame = 0
  let stopped = false

  const urls = { uNight: nightUrl, uDawn: dawnUrl, uDay: dayUrl, uPines: pinesUrl }
  Promise.all(Object.entries(urls).map(async ([name, url]) => [name, await loadTexture(gl, url)]))
    .then((loaded) => { textures = { ...Object.fromEntries(loaded), uNoise: noiseTexture(gl) } })
    .catch(() => host.classList.add('still'))

  function resize() {
    const { innerWidth, innerHeight, devicePixelRatio } = window
    const screen = innerWidth * innerHeight * devicePixelRatio ** 2
    const scale = devicePixelRatio * Math.min(1, Math.sqrt(MOST_PIXELS / screen)) * quality
    canvas.width = Math.round(innerWidth * scale)
    canvas.height = Math.round(innerHeight * scale)
    lastDrawn = 0
  }

  function draw(now) {
    if (stopped) return
    frame = requestAnimationFrame(draw)
    if (!textures || !program.isReady()) return
    if (sun.get() !== sunBefore || rings.length > 0) busyUntil = now + 300
    sunBefore = sun.get()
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

    const halfWidth = innerWidth / innerHeight / 2
    const ringValues = new Float32Array(32)
    rings.forEach((ring, index) =>
      ringValues.set([ring.x * halfWidth, ring.depth, (now - ring.start) / 1000, ring.strength], index * 4))

    gl.viewport(0, 0, canvas.width, canvas.height)
    program.draw({
      ...textures,
      uSize: [canvas.width, canvas.height],
      uTime: still ? 40 : now / 1000,
      uSun: sun.get(),
      uLook: [look.x, look.y],
      uShore: shore(),
      uRings: ringValues,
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
