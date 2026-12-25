import { useRef } from 'react'
import { money, MONTHS } from '../format.js'
import { glassOf } from '../insights.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import tumbler from './tumbler.glsl?raw'

/** What went out in a month, poured into a glass that holds what came in. */
export default function MonthGlass({ months, month, onAdd }) {
  const { wentOut } = months[month - 1]
  const glass = glassOf(months, month)
  const fill = useGlide(Math.min(1.15, glass.share), { stiffness: 36, damping: 10 })
  const stir = useRef(0)
  const over = useRef(0) // 1 once it has turned orange, because more went out than the glass holds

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
      <h2 id="tumbler-heading">Out in {MONTHS[month - 1]}</h2>
      <Painting className="art" shader={tumbler} values={values} />
      <p className="value"><Counter value={wentOut} /></p>
      <p className="note">{noteFor(glass, wentOut)}</p>
      <button type="button" className="button wide warm" onClick={onAdd}><Icon name="plus" />Add expense</button>
    </Card>
  )
}

function noteFor({ holds, isIncome, share }, wentOut) {
  if (isIncome) return share > 1 ? `${money(wentOut - holds)} more than came in` : `of ${money(holds)} that came in`
  if (holds === 0) return 'Nothing went out yet'
  return `Usually ${money(Math.round(holds))} a month`
}
