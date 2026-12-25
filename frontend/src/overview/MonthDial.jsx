import { motion, useTransform } from 'motion/react'
import { useRef } from 'react'
import moonUrl from '../art/moon.webp'
import { money, monthBefore, MONTHS } from '../format.js'
import { brightness } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import { useGlide } from '../ui/useGlide.js'

const TRACK = 84 // radius, in a drawing that is 200 wide
const MOON = 60
const MONTH_ANGLE = 30 // degrees. December is at the top, where a clock has 12.
const STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 3, PageDown: -3, Home: -12, End: 12 }

/**
 * A dial that turns through the months. The moon waxes with the share of the month's money that was kept. Next to it is
 * a small ledger of the month's cash, which starts with what the month before left over.
 */
export default function MonthDial({ months, month, onMonth }) {
  const flow = months[month - 1]
  const dial = useRef(null)
  const angle = useGlide(month * MONTH_ANGLE, { stiffness: 170, damping: 22 }, month * MONTH_ANGLE)
  const lit = useGlide(flow.count === 0 ? 0 : brightness(flow), { stiffness: 50, damping: 16 })

  const knobX = useTransform(angle, (now) => TRACK * Math.sin((now * Math.PI) / 180))
  const knobY = useTransform(angle, (now) => -TRACK * Math.cos((now * Math.PI) / 180))
  const passed = useTransform(angle, (now) => `${Math.max(0, now)} 360`)
  const shadow = useTransform(lit, moonShadow)

  function turn(event) {
    const box = dial.current.getBoundingClientRect()
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    const next = Math.round(((Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1) * 12) || 12
    const dragging = event.type === 'pointermove'
    if (dragging && Math.abs(next - month) > 6) return // not straight from December to January
    if (next !== month) onMonth(next)
  }

  function grab(event) {
    event.currentTarget.setPointerCapture(event.pointerId)
    turn(event)
  }

  function step(event) {
    if (!STEPS[event.key]) return
    event.preventDefault()
    onMonth(Math.min(12, Math.max(1, month + STEPS[event.key])))
  }

  const hasIncome = months[0].before > 0 || months.some(({ cameIn }) => cameIn > 0)
  const cash = hasIncome ? cashOf(flow, month) : null
  const result = cash ? { amount: Math.abs(flow.after), words: flow.after < 0 ? 'short' : 'in hand' } : resultOf(flow)
  return (
    <Card className="dial" aria-labelledby="dial-heading">
      <h2 id="dial-heading">{MONTHS[month - 1]}</h2>
      <div className="dial-parts">
        <svg
          ref={dial}
          className="art"
          viewBox="-100 -100 200 200"
          role="slider"
          tabIndex={0}
          aria-label="Month"
          aria-valuemin={1}
          aria-valuemax={12}
          aria-valuenow={month}
          aria-valuetext={`${MONTHS[month - 1]}, ${result.amount === null ? '' : `${money(Math.round(result.amount))} `}${result.words}`}
          onKeyDown={step}
        >
          <defs>
            <linearGradient id="dial-violet" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8f7bff" /><stop offset="1" stopColor="#e3d8ff" />
            </linearGradient>
            <radialGradient id="dial-bead" cx="0.35" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#fff" /><stop offset="0.45" stopColor="#ece6ff" /><stop offset="1" stopColor="#9c8af0" />
            </radialGradient>
            <radialGradient id="dial-halo">
              <stop offset="0.55" stopColor="#dfe5ff" stopOpacity="0.5" /><stop offset="1" stopColor="#dfe5ff" stopOpacity="0" />
            </radialGradient>
            <clipPath id="dial-moon"><circle r={MOON} /></clipPath>
            <filter id="dial-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6" /></filter>
          </defs>

          <motion.circle r={MOON + 20} fill="url(#dial-halo)" style={{ opacity: lit }} />
          <g clipPath="url(#dial-moon)">
            <image href={moonUrl} x={-MOON} y={-MOON} width={2 * MOON} height={2 * MOON} />
            <motion.path d={shadow} fill="#080d22" fillOpacity="0.9" filter="url(#dial-soft)" />
          </g>
          <circle className="dial-edge" r={MOON} />

          <circle className="dial-track" r={TRACK} />
          <motion.circle className="dial-passed" r={TRACK} pathLength="360" transform="rotate(-90)" strokeDasharray={passed} />
          {MONTHS.map((name, index) => {
            const at = ((index + 1) * MONTH_ANGLE * Math.PI) / 180
            return <circle key={name} className="dial-dot" cx={TRACK * Math.sin(at)} cy={-TRACK * Math.cos(at)} r="1.6" />
          })}
          <circle
            className="dial-grip"
            r={TRACK}
            onPointerDown={grab}
            onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && turn(event)}
          />
          <motion.circle className="dial-pulse" cx={knobX} cy={knobY} r="11.5" />
          <motion.circle className="dial-knob" cx={knobX} cy={knobY} r="11.5" fill="url(#dial-bead)" />
        </svg>
        <div className="dial-words">
          {cash ? (
            <dl className="cash">
              {cash.map(({ key, name, from, amount, sign = '' }) => (
                <div key={key}>
                  <dt>{name}{from && <> <span className="long">{from}</span><span className="short">{from.slice(0, 3)}</span></>}</dt>
                  <dd>{sign}<Counter value={Math.round(Math.abs(amount))} /></dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="value">{result.amount !== null && <Counter value={result.amount} />} {result.words}</p>
          )}
          <p className="note">Turn the dial to pick a month</p>
        </div>
      </div>
    </Card>
  )
}

function resultOf({ count, cameIn, spent, kept }) {
  if (count === 0) return { amount: null, words: 'Nothing yet' }
  if (cameIn === 0) return { amount: spent, words: 'spent' }
  return kept < 0 ? { amount: -kept, words: 'over' } : { amount: kept, words: 'kept' }
}

/**
 * A month's cash from the first line to the last: what the month before left, what was kept or used of it, what went into
 * investments, and what is left for the next month. Null as long as only the month itself has something to tell.
 */
function cashOf({ kept, invested, before, after }, month) {
  if (before === 0 && invested === 0) return null
  const lines = [{ key: 'after', name: after < 0 ? 'Short' : 'In hand', amount: after }]
  if (invested !== 0) lines.unshift({ key: 'invested', name: invested > 0 ? 'Invested' : 'Taken out', amount: invested, sign: invested > 0 ? '-' : '+' })
  if (kept !== 0) lines.unshift({ key: 'kept', name: kept > 0 ? 'Kept' : before + kept < 0 ? 'Over' : 'Used', amount: kept, sign: kept > 0 ? '+' : '-' })
  if (before !== 0) lines.unshift({ key: 'before', name: before < 0 ? 'Short in' : 'From', from: monthBefore(month), amount: before, sign: before < 0 ? '-' : '' })
  return lines
}

/** The dark part of a moon of which 0 to 1 is lit, from the right. The path runs down the left edge and back. */
function moonShadow(lit) {
  const part = Math.min(1, Math.max(0, lit))
  const r = MOON + 6
  const bulge = Math.abs(1 - 2 * part) * r
  return `M 0 ${-r} A ${r} ${r} 0 0 0 0 ${r} A ${bulge} ${r} 0 0 ${part > 0.5 ? 1 : 0} 0 ${-r} Z`
}
