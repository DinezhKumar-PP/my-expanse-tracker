import { useRef } from 'react'
import { keptShare } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import ring from './ring.glsl?raw'

/** How much of the money that came in was kept, as liquid in a ring of glass. */
export default function KeptRing({ flow, onAdd }) {
  const share = keptShare(flow)
  const fill = useGlide(Math.min(1, Math.max(0, share ?? 0)), { stiffness: 32, damping: 9 })
  const stir = useRef(0)

  function values() {
    stir.current = Math.min(1, Math.max(stir.current * 0.975, Math.abs(fill.getVelocity()) * 1.6))
    return { uFill: Math.max(0, fill.get()), uStir: stir.current < 0.004 ? 0 : stir.current }
  }

  return (
    <Card className="kept" aria-labelledby="kept-heading">
      <h2 id="kept-heading">Kept</h2>
      <Painting className="kept-ring" shader={ring} values={values}>
        <p className="kept-share" style={{ '--signs': percent(share).length }}>
          {share === null ? <span>–</span> : <Counter value={Math.round(share * 100)} format={(now) => `${now}%`} />}
        </p>
      </Painting>
      <p className="kept-words">{wordsFor(share, flow)}</p>
      <dl className="stats">
        <div><dt>Came in</dt><dd><Counter value={Math.round(flow.cameIn)} /></dd></div>
        <div><dt>Went out</dt><dd><Counter value={Math.round(flow.wentOut)} /></dd></div>
      </dl>
      <button type="button" className="button wide" onClick={onAdd}><Icon name="plus" />Add income</button>
    </Card>
  )
}

const percent = (share) => `${Math.round(share * 100)}%`

function wordsFor(share, { cameIn, wentOut }) {
  const ofHundred = Math.round(share * 100)
  if (share === null) return wentOut > 0 ? 'Add what came in to see how much of it you keep.' : 'Add what comes in, and watch the ring fill.'
  if (ofHundred > 0) return <>You kept <strong>₹{ofHundred}</strong> of every ₹100 that came in.</>
  return wentOut > cameIn ? 'More went out than came in.' : 'Everything that came in went out again.'
}
