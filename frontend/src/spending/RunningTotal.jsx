import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { dayOf, money, MONTHS } from '../format.js'
import { runningTotals } from '../insights.js'
import { daysOf, nameOf } from '../period.js'
import { BOUNCY } from '../ui/motion.js'
import { axisSteps } from './axis.js'
import Gridlines from './Gridlines.jsx'
import './spending.css'

const LABELS = [1, 5, 10, 15, 20, 25, 30]

/** What had been spent by the end of each day of a month: a line that climbs next to the one of the month before. */
export default function RunningTotal({ period, entries, previous, color, nothing }) {
  const gradient = useId()
  const box = useRef(null)
  const [hovered, setHovered] = useState(null) // a day of the month
  const { all, begun } = daysOf(period)
  const now = runningTotals(entries, period).slice(0, Math.max(begun, ...entries.map(dayOf))) // some are dated ahead
  const before = previous.entries.length > 0 ? runningTotals(previous.entries, previous) : []
  const highest = Math.max(0, ...now, ...before)
  if (highest === 0) return <p className="nothing">{nothing} in {nameOf(period)}.</p>

  const steps = axisSteps(highest)
  const length = Math.max(all, before.length)
  const x = (day) => (day / length) * 100
  const y = (amount) => 100 - (amount / steps.at(-1)) * 100
  const lineOf = (totals) => `M0 100${totals.map((total, index) => `L${x(index + 1)} ${y(total)}`).join('')}`

  const month = MONTHS[period.month - 1]
  const today = { day: now.length, total: now.at(-1) }
  const upTo = (totals, day) => totals[Math.min(day, totals.length) - 1]
  const spoken = [
    now.length > 0 && `${money(today.total)} by ${today.day} ${month}.`,
    before.length > 0 && `${money(upTo(before, today.day || length))} by the same day in ${nameOf(previous)}.`,
  ]

  function point(event) {
    const { left, width } = box.current.getBoundingClientRect()
    setHovered(Math.min(length, Math.max(1, Math.ceil(((event.clientX - left) / width) * length))))
  }

  return (
    <div className="chart running" style={{ '--gel': color }}>
      <Gridlines steps={steps} />
      <div
        ref={box}
        className="running-lines"
        role="img"
        aria-label={spoken.filter(Boolean).join(' ')}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setHovered(null)}
      >
        <motion.svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          initial={{ clipPath: 'inset(-10% 100% -10% 0%)' }}
          animate={{ clipPath: 'inset(-10% -5% -10% 0%)' }}
          transition={{ duration: 1.1, delay: 0.3, ease: [0.3, 0.1, 0.2, 1] }}
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop className="running-top" offset="0" /><stop className="running-bottom" offset="1" />
            </linearGradient>
          </defs>
          {now.length > 0 && <path d={`${lineOf(now)}V100Z`} fill={`url(#${gradient})`} />}
          {before.length > 0 && <path className="running-before" d={lineOf(before)} />}
          {now.length > 0 && <path className="running-now" d={lineOf(now)} />}
        </motion.svg>
        {now.length > 0 && (
          <motion.span
            className="running-end"
            style={{ left: `${x(today.day)}%`, top: `${y(today.total)}%` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ ...BOUNCY, delay: 1.2 }}
          />
        )}
        <AnimatePresence>
          {hovered !== null && (
            <motion.div
              className="running-tip"
              style={{ left: `${x(hovered)}%` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <p style={{ translate: `${-x(hovered)}% 0` }}>
                {hovered <= now.length && <><strong>{money(now[hovered - 1])}</strong>by {hovered} {month}</>}
                {before.length > 0 && <span>{money(upTo(before, hovered))} by {Math.min(hovered, before.length)} {nameOf(previous)}</span>}
                {hovered > now.length && before.length === 0 && <span>{hovered} {month} is still to come</span>}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="running-days" aria-hidden="true">
        {LABELS.map((day) => <span key={day} style={{ left: `${x(day)}%` }}>{day}</span>)}
      </p>
    </div>
  )
}
