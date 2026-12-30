import { useRef } from 'react'
import { money } from '../format.js'
import { investedPart, keptShare } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { useLayers } from '../ui/layers.js'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import ring from './ring.glsl?raw'
import './overview.css'

/** The lowest percentage to show. Below it hardly anything came in, and the number stops making sense. */
const LEAST = -999
const SPRING = { stiffness: 32, damping: 9 }
const NOBODY = []

export default function KeptRing({ flow, onAdd }) {
  return (
    <Card className="kept" aria-labelledby="kept-heading">
      <h2 id="kept-heading">Kept</h2>
      <Ring flow={flow} />
      <p className="kept-words">{wordsFor(keptShare(flow), flow)}</p>
      <Stats flow={flow} />
      <button type="button" className="button wide" onClick={onAdd}><Icon name="plus" />Add an entry</button>
    </Card>
  )
}

/**
 * How much of the money that came in was kept, as liquid in a ring of glass. The green part of it is invested. When more was spent
 * than came in, red liquid runs the other way round. As long as nothing came in there is no share of it. Then the ring says the
 * amount that is missing, and all of it is red.
 */
export function Ring({ flow }) {
  const share = keptShare(flow)
  const isAmount = share === null
  const value = isAmount ? -Math.round(flow.spent) : Math.round(share * 100)
  const format = isAmount ? money : inWords
  const signs = isAmount ? money(value).replace(/[-,]/g, '').length + 1 : inWords(value).length // commas are narrow
  return (
    <LiquidRing fill={share ?? Math.sign(value)} green={investedPart(flow)}>
      <p className={value < 0 ? 'kept-share in-minus' : 'kept-share'} style={{ '--signs': signs }}>
        {isAmount && value === 0 ? <span>–</span> : <Counter key={isAmount ? 'amount' : 'share'} value={value} format={format} />}
      </p>
    </LiquidRing>
  )
}

/**
 * A ring of glass, filled up to a share of its way round. Another share, of the liquid, is green. Both are from 0 to 1. A fill below
 * zero, down to -1, is red and goes the other way round. If the liquid belongs to several people, parts: [{ color, amount }] says
 * who has how much of it, and nothing is green.
 */
export function LiquidRing({ fill: share, green: greenShare = 0, parts = NOBODY, children }) {
  const fill = useGlide(clamped(share), SPRING)
  const green = useGlide(greenShare, { stiffness: 32, damping: 12 }, greenShare === 1 ? 1 : 0)
  const layers = useLayers(parts, share, SPRING)
  const stir = useRef(0)
  const side = useRef(0) // of the top, on which the liquid is: 1 or -1

  /** It drains to the top before it goes to the other side, and never gets there only because the spring swings past zero. */
  function level() {
    const now = fill.get()
    if (now * share > 0) side.current = Math.sign(now)
    return now * side.current > 0 ? clamped(now) : 0
  }

  function values() {
    const isLayered = parts.some(({ amount }) => amount > 0)
    stir.current = Math.min(1, Math.max(stir.current * 0.975, (isLayered ? layers.speed() : Math.abs(fill.getVelocity())) * 1.6))
    return {
      uGreen: Math.min(1, Math.max(0, green.get())),
      ...layers.uniforms(),
      ...(!isLayered && { uFill: level() }),
      uLayered: isLayered ? 1 : 0,
      uStir: stir.current < 0.004 ? 0 : stir.current,
    }
  }

  return <Painting className="kept-ring" shader={ring} values={values}>{children}</Painting>
}

export function Stats({ flow: { cameIn, spent, invested, kept } }) {
  return (
    <dl className="stats">
      <Stat name="Came in" amount={cameIn} />
      <Stat name="Spent" amount={spent} />
      {/* What was kept is made up of these two. */}
      {invested !== 0 && <Stat name={invested > 0 ? 'Invested' : 'Out of savings'} amount={invested} dot="green" />}
      {invested !== 0 && <Stat name={kept < invested ? 'Out of your cash' : 'Kept in cash'} amount={kept - invested} dot="warm" />}
    </dl>
  )
}

function Stat({ name, amount, dot }) {
  return <div><dt data-dot={dot}>{name}</dt><dd><Counter value={Math.round(Math.abs(amount))} /></dd></div>
}

const clamped = (share) => Math.max(-1, Math.min(1, share))

const inWords = (percent) => (percent < LEAST ? `<${LEAST}%` : `${percent}%`)

function wordsFor(share, { cameIn, spent }) {
  const ofHundred = Math.round(share * 100)
  if (share === null) return spent > 0 ? 'Add what came in to see how much of it you keep.' : 'Add what comes in, and watch the ring fill.'
  if (ofHundred > 0) return <>You kept <strong>₹{ofHundred}</strong> of every ₹100 that came in.</>
  return spent > cameIn ? 'You spent more than came in.' : 'Everything that came in was spent.'
}
