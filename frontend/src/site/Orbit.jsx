import { useEffect, useRef } from 'react'
import { lookOf } from '../categories.js'
import { prefersStillness } from '../scene/sky.js'

const THINGS = ['INCOME', 'HOUSING', 'EATING_OUT', 'TRAVEL', 'SHOPPING', 'TRANSPORT', 'SAVINGS', 'ENTERTAINMENT', 'EDUCATION']
const TURN_MS = 32_000
const ARRIVE_MS = 1100

const clamp = (part) => Math.min(1, Math.max(0, part))
/** From 0 to 1, a little too far at first. */
const swing = (part) => 1 + 2.7 * (part - 1) ** 3 + 1.7 * (part - 1) ** 2

/**
 * Things that circle around what is inside, in front of it and behind it. They go faster while the page is scrolled, and
 * passing, a motion value from 0 to 1, carries them away past the viewer. height is that of their path, as a part of the whole.
 */
export default function Orbit({ passing, height: pathHeight = 0.17, className = '', children }) {
  const scene = useRef(null)

  useEffect(() => {
    const things = [...scene.current.querySelectorAll('.orbit-thing')]
    const still = prefersStillness()
    const pointer = { x: 0, y: 0 }
    const lean = { x: 0, y: 0 }
    let [width, height] = [0, 0]
    let [turn, push, scrolled] = [0, 0, scrollY]
    let [began, before, frame] = [0, 0, 0]

    function place(now, arrived) {
      const away = (passing?.get() ?? 0) ** 2
      things.forEach((thing, index) => {
        const here = arrived ? 1 : swing(clamp((now - began - 500 - index * 90) / ARRIVE_MS))
        const angle = (index / things.length + turn) * 2 * Math.PI
        const [side, front] = [Math.sin(angle), Math.cos(angle)] // front is 1 before the middle and -1 behind it
        const reach = here * (1 + 2.6 * away)
        const x = side * (Math.min(width * 0.44, height * (pathHeight > 0.3 ? 2 : 0.98)) + lean.x * 16 * front) * reach
        const y = (front * height * (pathHeight + lean.y * 0.07) + Math.sin(now / 900 + index * 2) * 6) * reach
        const size = here * (0.8 + 0.25 * front) * (1 + 2.4 * away)
        const tilt = Math.sin(now / 1300 + index) * 9
        thing.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
          + ` scale(${size.toFixed(3)}) rotate(${tilt.toFixed(1)}deg)`
        thing.style.zIndex = front > 0 ? 3 : 1
        thing.style.opacity = clamp(1 - (away - 0.35) * 2.2) * (0.86 + 0.14 * front)
      })
    }

    function draw(now) {
      frame = requestAnimationFrame(draw)
      const passed = Math.min(60, now - (before || now))
      before = now
      began ||= now
      push += (Math.min(9, Math.abs(scrollY - scrolled) * 0.35) - push) * 0.08
      scrolled = scrollY
      turn += (passed / TURN_MS) * (1 + push)
      lean.x += (pointer.x - lean.x) * 0.06
      lean.y += (pointer.y - lean.y) * 0.06
      place(now, false)
    }

    const sizes = new ResizeObserver(([{ contentRect }]) => {
      width = contentRect.width
      height = contentRect.height
      if (still) place(0, true)
    })
    const views = new IntersectionObserver(([{ isIntersecting }]) => {
      cancelAnimationFrame(frame)
      before = 0
      if (isIntersecting && !still) frame = requestAnimationFrame(draw)
    })
    const follow = ({ clientX, clientY }) => {
      pointer.x = (clientX / innerWidth) * 2 - 1
      pointer.y = (clientY / innerHeight) * 2 - 1
    }
    sizes.observe(scene.current)
    views.observe(scene.current)
    window.addEventListener('pointermove', follow)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      views.disconnect()
      window.removeEventListener('pointermove', follow)
    }
  }, [passing, pathHeight])

  return (
    <div ref={scene} className={`orbit ${className}`}>
      {THINGS.map((category) => (
        <img key={category} className="orbit-thing" src={lookOf(category).icon} alt="" draggable={false} />
      ))}
      {children}
    </div>
  )
}
