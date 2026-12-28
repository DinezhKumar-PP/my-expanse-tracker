import { AnimatePresence, motion, useTransform } from 'motion/react'
import afternoonUrl from '../art/peak-afternoon.webp'
import eveningUrl from '../art/peak-evening.webp'
import morningUrl from '../art/peak-morning.webp'
import nightUrl from '../art/peak-night.webp'
import { money } from '../format.js'
import { fullNameOf, nameOf } from '../period.js'
import { useDaylight } from '../scene/sky.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { useGlide } from '../ui/useGlide.js'

const PEAKS = { morning: morningUrl, afternoon: afternoonUrl, evening: eveningUrl, night: nightUrl }
const WIDTH = 1600
const HEIGHT = 726

// Where the ridge runs on the pictures, from the clouds to the summit, in percent of its width and height.
const TRAIL = [
  [28.7, 60.3], [31.3, 57.7], [34, 55.1], [36.7, 51.5], [39.4, 50.7], [42, 47.2], [44.7, 44.4], [47.3, 40.7],
  [49.9, 37.6], [52.5, 34.9], [55.1, 30.7], [57.8, 27.8], [60.4, 24], [62.9, 20.2], [65.5, 15.3], [68, 10.1],
].map(([x, y]) => [(x / 100) * WIDTH, (y / 100) * HEIGHT])
const LAST = TRAIL.length - 1
const FLAG_STRIPS = 16

/** The point that is part of the way up the trail, from 0 at the clouds to 1 at the summit. */
function pointAt(progress, axis) {
  const place = Math.min(1, Math.max(0, progress)) * LAST
  const below = Math.min(LAST - 1, Math.floor(place))
  return TRAIL[below][axis] + (TRAIL[below + 1][axis] - TRAIL[below][axis]) * (place - below)
}

/** Everything kept so far as a climb: lights come on along the ridge, up to the next round sum at the summit. */
export default function Climb({ climb, period, finished, withInvestments, onOpenLedger }) {
  const { from, to, progress, slipped, left } = climb
  const height = useGlide(progress, { stiffness: 22, damping: 11 })
  return (
    <Card className="climb" aria-labelledby="climb-heading">
      <Ridge height={height} reached={progress} firstLight={0.5} />

      <div className="climb-words">
        <h2 id="climb-heading">{headingFor({ period, finished, slipped })}</h2>
        <p className="climb-goal"><Counter value={Math.round(to)} /></p>
        <p className="note">{noteFor({ from, slipped, left, finished })}</p>
        {withInvestments && <p className="note">Cash and investments together</p>}
        <button type="button" className="button" onClick={onOpenLedger}>Open ledger<Icon name="arrow" /></button>
      </div>
    </Card>
  )
}

/**
 * The mountain with the trail to its summit, in the light of the lake. height is a motion value for where the climber is, from 0
 * to 1. The lights are on up to what has been reached, and the first of them comes on after so many seconds.
 */
export function Ridge({ height, reached, firstLight = 0 }) {
  const climberX = useTransform(height, (now) => pointAt(now, 0))
  const climberY = useTransform(height, (now) => pointAt(now, 1))
  const lights = Math.round(reached * LAST)
  const daylight = useDaylight()

  return (
    <>
      <svg className="climb-picture" data-light={daylight} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <defs>
          <radialGradient id="climb-glow">
            <stop offset="0" stopColor="#fff" /><stop offset="0.16" stopColor="#ffe2a8" />
            <stop offset="0.34" stopColor="#ff9a3c" stopOpacity="0.62" /><stop offset="1" stopColor="#ff7a1f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <AnimatePresence initial={false}>
          <motion.image
            key={daylight}
            href={PEAKS[daylight]}
            width={WIDTH}
            height={HEIGHT}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 1.6 } }}
            exit={{ opacity: 0, transition: { delay: 1.6, duration: 0.2 } }} // the new picture comes up over it
          />
        </AnimatePresence>
        <polyline className="climb-trail" points={TRAIL.map((point) => point.join()).join(' ')} />
        {TRAIL.map(([x, y], index) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <circle className="climb-stop" r="4.5" />
            {index <= lights && reached > 0 && (
              <motion.circle
                r="30"
                fill="url(#climb-glow)"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 12, delay: firstLight && firstLight + index * 0.085 }}
              />
            )}
          </g>
        ))}
        <Flag x={TRAIL[LAST][0]} y={TRAIL[LAST][1]} />
        {reached > 0 && (
          <>
            <motion.circle className="climber-pulse" cx={climberX} cy={climberY} r="30" />
            <motion.circle cx={climberX} cy={climberY} r="52" fill="url(#climb-glow)" />
          </>
        )}
      </svg>
      <div className="climb-mist" data-light={daylight} aria-hidden="true" />
    </>
  )
}

function headingFor({ period, finished, slipped }) {
  if (finished) return `${fullNameOf(period)} closed at`
  return slipped ? `Back to where ${period.month ? nameOf(period) : 'the year'} began` : 'Next stop'
}

function noteFor({ from, slipped, left, finished }) {
  if (finished) return `${slipped ? 'Down' : 'Up'} from ${money(Math.round(from))} at the start`
  return `${money(Math.ceil(left))} to go${slipped ? '' : `, up from ${money(Math.round(from))}`}`
}

function Flag({ x, y }) {
  return (
    <g className="flag" transform={`translate(${x} ${y})`}>
      <path className="flag-pole" d="M0 2V-62" />
      {Array.from({ length: FLAG_STRIPS }, (_, strip) => (
        <rect key={strip} x={1 + strip * 3} y={-62 + strip * 0.6} width="3.6" height={28 - strip * 1.2} style={{ animationDelay: `${strip * 0.055 - 2}s` }} />
      ))}
    </g>
  )
}
