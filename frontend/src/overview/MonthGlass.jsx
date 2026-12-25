import { useRef } from 'react'
import { money, monthBefore, MONTHS } from '../format.js'
import { glassOf } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import tumbler from './tumbler.glsl?raw'

/** What was spent in a month, poured into a glass that holds what came in. Money from earlier months helps out. */
export default function MonthGlass({ months, month, onAdd }) {
  const { spent } = months[month - 1]
  const glass = glassOf(months, month)
  const fill = useGlide(Math.min(1.15, glass.share), { stiffness: 36, damping: 10 })
  const stir = useRef(0)
  const over = useRef(0) // 1 once it has turned orange, because more was spent than there was

  function values() {
    const speed = fill.getVelocity()
    stir.current = Math.min(1, Math.max(stir.current * 0.98, Math.abs(speed) * 1.1))
    const turning = (glass.share > 1 && fill.get() > 0.97 ? 1 : 0) - over.current
    over.current += Math.abs(turning) < 0.01 ? turning : turning * 0.12
    return {
      uFill: Math.max(0, fill.get()),
      uOver: over.current,
      uStir: stir.current < 0.004 ? 0 : stir.current,
      uPour: Math.min(1, Math.max(0, speed * 5 - 0.2)),
    }
  }

  return (
    <Card className="tumbler" aria-labelledby="tumbler-heading">
      <h2 id="tumbler-heading">Spent in {MONTHS[month - 1]}</h2>
      <Painting className="art" shader={tumbler} values={values} />
      <p className="value"><Counter value={spent} /></p>
      <p className="note">{noteFor(glass, month)}</p>
      <button type="button" className="button wide warm" onClick={onAdd}><Icon name="plus" />Add expense</button>
    </Card>
  )
}

function noteFor({ holds, of, fromBefore, over }, month) {
  if (over > 0) return `${money(over)} more than ${of === 'income' && fromBefore === 0 ? 'came in' : 'you had'}`
  if (fromBefore > 0) return `${money(fromBefore)} of it from earlier months`
  if (of === 'income') return `of ${money(holds)} that came in`
  if (of === 'leftOver') return `of ${money(Math.round(holds))} left from ${monthBefore(month)}`
  if (holds === 0) return 'Nothing spent yet'
  return `Usually ${money(Math.round(holds))} a month`
}
