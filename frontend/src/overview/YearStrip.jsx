import { animate, AnimatePresence, motion, useMotionValue } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { dateOfDay, dayOfYear, daysIn, money, MONTHS, shortDate, thisYear, today, weekday } from '../format.js'
import { dayFlows } from '../insights.js'
import { prefersStillness } from '../scene/sky.js'
import Card from '../ui/Card.jsx'
import { SPRING } from '../ui/motion.js'

const COOL = '#b4e0ff'
const GREEN = '#0f9d63'
const WARM = '#ff9d4a'
const NARROWEST_BAR = 1.9 // pixels a day needs to have its own bar. With less, a bar stands for a week.

/** Every day of the year: what was spent, what was invested, and the days on which money came in. */
export default function YearStrip({ year, entries, month, onMonth }) {
  const chart = useRef(null)
  const canvas = useRef(null)
  const growth = useMotionValue(0)
  const [width, setWidth] = useState(0)
  const [hovered, setHovered] = useState(null)
  const days = useMemo(() => dayFlows(entries, year), [entries, year])
  const passed = passedDays(year)

  const size = width > 0 && width / days.length < NARROWEST_BAR ? 7 : 1
  const bars = useMemo(() => groupsOf(days, size), [days, size])

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setWidth(contentRect.width))
    observer.observe(chart.current)
    return () => observer.disconnect()
  }, [])

  // The bars grow from the start of the year to its end.
  useEffect(() => {
    if (prefersStillness()) return growth.jump(1)
    growth.jump(0)
    const growing = animate(growth, 1, { duration: 1.6, ease: 'linear', delay: 0.35 })
    return () => growing.stop()
  }, [growth, year])

  useEffect(() => {
    const target = canvas.current // still there if the strip is taken away while its bars grow
    const draw = () => drawBars(target, { bars, size, passed, hovered, growth: growth.get() })
    draw()
    return growth.on('change', draw)
  }, [bars, size, passed, hovered, growth, width])

  function point(event) {
    const box = chart.current.getBoundingClientRect()
    const bar = Math.floor(((event.clientX - box.left) / box.width) * days.length / size)
    setHovered(Math.min(bars.length - 1, Math.max(0, bar)))
  }

  const monthStart = dayOfYear(`${year}-${String(month).padStart(2, '0')}-01`) - 1
  const monthLength = daysOfMonth(year, month)
  const percent = (day) => `${(day / days.length) * 100}%`

  return (
    <Card className="strip" flat aria-labelledby="strip-heading">
      <div className="card-heading">
        <h2 id="strip-heading">Every {size === 7 ? 'week' : 'day'} of {year}</h2>
        <p className="legend"><span>Spent</span><span className="put-in">Invested</span><span className="came-in">Came in</span></p>
      </div>

      <div
        ref={chart}
        className="strip-chart"
        role="img"
        aria-label={`What was spent, was invested and came in, ${size === 7 ? 'week by week' : 'day by day'}. The ledger lists the same amounts.`}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setHovered(null)}
      >
        <motion.span
          className="strip-month"
          initial={false}
          animate={{ left: percent(monthStart), width: percent(monthLength) }}
          transition={SPRING}
        />
        <canvas ref={canvas} />
        {passed > 0 && passed < days.length && (
          <motion.span className="strip-today" style={{ left: percent(passed - 0.5) }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 1.7, ...SPRING }} />
        )}
        <AnimatePresence>
          {hovered !== null && bars[hovered] && (
            <motion.p
              className="strip-tip"
              style={{ left: `clamp(6.5rem, ${percent((hovered + 0.5) * size)}, calc(100% - 6.5rem))` }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <span>{nameOf(year, hovered, size)}</span>
              {tipFor(bars[hovered], (hovered + 1) * size - size >= passed)}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="strip-months" style={{ gridTemplateColumns: MONTHS.map((_, index) => `${daysOfMonth(year, index + 1)}fr`).join(' ') }}>
        {MONTHS.map((name, index) => (
          <button key={name} type="button" aria-label={name} aria-pressed={month === index + 1} onClick={() => onMonth(index + 1)}>
            <span className="long">{name.slice(0, 3)}</span><span className="short">{name[0]}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}

/** How many days of a year have begun. */
function passedDays(year) {
  if (year === thisYear()) return dayOfYear(today())
  return year < thisYear() ? daysIn(year) : 0
}

const daysOfMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()

function groupsOf(days, size) {
  const groups = []
  for (let start = 0; start < days.length; start += size) {
    const group = { cameIn: 0, spent: 0, invested: 0 }
    for (const day of days.slice(start, start + size)) {
      group.cameIn += day.cameIn
      group.spent += day.spent
      group.invested += day.invested
    }
    groups.push(group)
  }
  return groups
}

function nameOf(year, index, size) {
  const first = { date: dateOfDay(year, index * size + 1) }
  if (size === 1) return `${weekday(first.date)}, ${shortDate(first)}`
  return `${shortDate(first)} to ${shortDate({ date: dateOfDay(year, Math.min(daysIn(year), (index + 1) * size)) })}`
}

function tipFor({ cameIn, spent, invested }, isAhead) {
  const parts = [
    spent > 0 && `${money(spent)} spent`,
    invested > 0 && `${money(invested)} invested`,
    invested < 0 && `${money(-invested)} out of savings`,
    cameIn > 0 && `${money(cameIn)} came in`,
  ].filter(Boolean)
  return parts.join(', ') || (isAhead ? 'Still to come' : 'Nothing')
}

/** Heights follow the square root of the amount. A salary is a hundred times a bus ticket, and both should show. */
function drawBars(canvas, { bars, size, passed, hovered, growth }) {
  const scale = Math.min(devicePixelRatio, 3)
  const width = canvas.offsetWidth
  const height = canvas.offsetHeight
  if (!width) return
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  context.scale(scale, scale)

  const most = Math.sqrt(Math.max(1, ...bars.map((bar) => Math.max(bar.cameIn, bar.spent, bar.invested))))
  const step = width / bars.length
  const thick = Math.min(9, Math.max(1, step * 0.62))
  const floor = height - 1.5

  bars.forEach((bar, index) => {
    const x = (index + 0.5) * step
    const begun = index * size < passed
    const turn = Math.min(1, Math.max(0, growth * 2.2 - (index / bars.length) * 1.2))
    const grown = 1 - (1 - turn) ** 3 * Math.cos(turn * 7) // a little overshoot
    context.globalAlpha = hovered === null || hovered === index ? 1 : 0.5

    context.fillStyle = `rgb(255 255 255 / ${begun ? 0.42 : 0.2})`
    context.beginPath()
    context.roundRect(x - thick / 2, floor - 2, thick, 2.5, 1)
    context.fill()

    const pillars = [[bar.cameIn, WARM], [bar.spent, COOL], [bar.invested, GREEN]]
      .filter(([amount]) => amount > 0)
      .sort(([a], [b]) => b - a) // the lowest in front
    for (const [amount, tint] of pillars) {
      const tall = Math.max(3, (Math.sqrt(amount) / most) * (height - 4) * grown)
      const fill = context.createLinearGradient(0, floor - tall, 0, floor)
      fill.addColorStop(0, tint)
      fill.addColorStop(1, `${tint}99`)
      context.fillStyle = fill
      if (tint === WARM) {
        context.shadowColor = '#ff7a2a'
        context.shadowBlur = 9 * scale
      }
      context.beginPath()
      context.roundRect(x - thick / 2, floor - tall, thick, tall, Math.min(thick / 2, 3))
      context.fill()
      context.shadowBlur = 0
    }
  })
}
