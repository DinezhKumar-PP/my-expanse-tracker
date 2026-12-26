import { useRef } from 'react'
import { money } from '../format.js'
import { glassOf } from '../insights.js'
import { nameOf, periodBefore, timeOf } from '../period.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import tumbler from './tumbler.glsl?raw'

/** What was spent in a month or a year, poured into a glass that holds what came in. Money from earlier helps out. */
export default function SpentGlass({ period, flow, usual, onAdd }) {
  const glass = glassOf(flow, period.month ? usual : flow.spent)
  return (
    <Card className="tumbler" aria-labelledby="tumbler-heading">
      <h2 id="tumbler-heading">Spent in {nameOf(period)}</h2>
      <Tumbler share={glass.share} />
      <p className="value"><Counter value={flow.spent} /></p>
      <p className="note">{noteFor(glass, period, usual)}</p>
      <button type="button" className="button wide warm" onClick={onAdd}><Icon name="plus" />Add expense</button>
    </Card>
  )
}

/** A drinking glass, filled up to a share of its height. It turns orange once more than all of it would have to go in. */
export function Tumbler({ share }) {
  const fill = useGlide(Math.min(1.15, share), { stiffness: 36, damping: 10 })
  const stir = useRef(0)
  const over = useRef(0) // 1 once it has turned orange

  function values() {
    const speed = fill.getVelocity()
    stir.current = Math.min(1, Math.max(stir.current * 0.98, Math.abs(speed) * 1.1))
    const turning = (share > 1 && fill.get() > 0.97 ? 1 : 0) - over.current
    over.current += Math.abs(turning) < 0.01 ? turning : turning * 0.12
    return {
      uFill: Math.max(0, fill.get()),
      uOver: over.current,
      uStir: stir.current < 0.004 ? 0 : stir.current,
      uPour: Math.min(1, Math.max(0, speed * 5 - 0.2)),
    }
  }

  return <Painting className="art" shader={tumbler} values={values} />
}

function noteFor({ holds, of, fromBefore, over }, period, usual) {
  if (over > 0) return `${money(over)} more than ${of === 'income' && fromBefore === 0 ? 'came in' : 'you had'}`
  if (fromBefore > 0) return `${money(fromBefore)} of it from earlier ${period.month ? 'months' : 'years'}`
  if (of === 'income') return `of ${money(holds)} that came in`
  if (of === 'leftOver') return `of ${money(Math.round(holds))} left from ${nameOf(periodBefore(period))}`
  if (usual > 0) return `Usually ${money(Math.round(usual))} a month`
  return timeOf(period) === 'past' ? 'Nothing was spent' : 'Nothing spent yet'
}
