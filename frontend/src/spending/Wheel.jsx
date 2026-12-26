import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { lookOf } from '../categories.js'
import { money, shortMoney } from '../format.js'
import { nameOf, shortNameOf } from '../period.js'
import { prefersStillness } from '../scene/sky.js'
import { rgbOf } from '../ui/gl.js'
import Painting from '../ui/Painting.jsx'
import { BOUNCY, SOFT } from '../ui/motion.js'
import shader from './wheel.glsl?raw'

const PLACES = 11 // as many as wheel.glsl draws
const HUB = 0.235, RIM = 0.9 // of half the painting's width, the same as in wheel.glsl
const ICON_RADIUS = 44.5 // percent of the wheel's width

/** Every category has its own place, so a month or a year can be compared with another at a glance. */
export default function Wheel({ categories, labels, now, before, period, picked, onPick }) {
  const [hovered, setHovered] = useState(null)
  const places = categories.slice(0, PLACES)
  const most = Math.max(1, ...places.flatMap(({ code }) => [now[code] ?? 0, before[code] ?? 0]))
  const total = Object.values(now).reduce((sum, amount) => sum + amount, 0)
  const reachOf = (amounts) => places.map(({ code }) => Math.sqrt((amounts[code] ?? 0) / most)) // so that its area is its share

  const colors = useMemo(() => {
    const parts = places.flatMap(({ code }) => rgbOf(lookOf(code).color))
    return Float32Array.from({ length: PLACES * 3 }, (_, index) => parts[index] ?? 0)
  }, [places])

  // The wedges chase their targets on springs of their own.
  const springs = useRef(null)
  const last = useRef(0)

  function values() {
    const time = performance.now()
    const step = Math.min(0.032, (time - (last.current || time)) / 1000)
    last.current = time
    springs.current ??= Array.from({ length: PLACES }, () => ({ reach: 0, speed: 0, before: 0, lift: 0, wait: 0 }))
    const reach = reachOf(now), dotted = reachOf(before)
    const active = hovered ?? picked
    const still = prefersStillness()
    springs.current.forEach((wedge, index) => {
      if (still) {
        const lift = places[index]?.code === active ? 1 : 0
        return void Object.assign(wedge, { reach: reach[index] ?? 0, before: dotted[index] ?? 0, lift })
      }
      if (wedge.wait < 0.25 + index * 0.05) return void (wedge.wait += step)
      const target = reach[index] ?? 0
      for (let half = 0; half < 2; half++) {
        wedge.speed += ((target - wedge.reach) * 120 - wedge.speed * 11) * (step / 2)
        wedge.reach += wedge.speed * (step / 2)
      }
      if (Math.abs(target - wedge.reach) + Math.abs(wedge.speed) < 0.0005) wedge.reach = target
      wedge.before += ((dotted[index] ?? 0) - wedge.before) * Math.min(1, step * 5)
      wedge.lift += ((places[index]?.code === active ? 1 : 0) - wedge.lift) * Math.min(1, step * 12)
      if (wedge.lift < 0.002) wedge.lift = 0
    })
    const list = (key) => Float32Array.from(springs.current, (wedge) => Math.max(0, wedge[key]))
    return { uReach: list('reach'), uBefore: list('before'), uLift: list('lift'), uColors: colors }
  }

  function placeUnder(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const half = Math.min(box.width, box.height) / 2
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2
    const away = Math.hypot(x, y) / half
    if (away < HUB || away > RIM + 0.06) return null
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1
    return places[Math.floor(turn * PLACES)]?.code ?? null
  }

  const shown = hovered ?? picked
  return (
    <div className="wheel">
      <Painting className="wheel-dish" shader={shader} values={values}>
        <div
          className="wheel-surface"
          onPointerMove={(event) => setHovered(placeUnder(event))}
          onPointerLeave={() => setHovered(null)}
          onClick={(event) => {
            const code = placeUnder(event)
            onPick(code === picked ? null : code)
          }}
        />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={shown ?? 'all'}
            className="wheel-hub"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={SOFT}
          >
            <strong>{shortMoney(shown ? now[shown] ?? 0 : total)}</strong>
            {shown ? <span>{labels[shown]}</span> : (
              <span>in <span className="long">{nameOf(period)}</span><span className="short">{shortNameOf(period)}</span></span>
            )}
          </motion.p>
        </AnimatePresence>
      </Painting>

      {places.map(({ code, label }, index) => {
        const angle = ((index + 0.5) / PLACES) * 2 * Math.PI
        const amount = now[code] ?? 0
        return (
          <motion.button
            key={code}
            type="button"
            className="wheel-category"
            style={{ left: `${50 + ICON_RADIUS * Math.sin(angle)}%`, top: `${50 - ICON_RADIUS * Math.cos(angle)}%`, x: '-50%', y: '-50%' }}
            aria-label={`${label}, ${money(amount)}`}
            aria-pressed={picked === code}
            data-empty={amount === 0 || undefined}
            data-shown={shown === code || undefined}
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...BOUNCY, delay: 0.35 + index * 0.06 }}
            onPointerEnter={() => setHovered(code)}
            onPointerLeave={() => setHovered(null)}
            onClick={() => onPick(picked === code ? null : code)}
          >
            <img src={lookOf(code).icon} alt="" draggable={false} style={{ animationDelay: `${index * -0.7}s` }} />
            <span>{shortMoney(amount)}</span>
          </motion.button>
        )
      })}
    </div>
  )
}
