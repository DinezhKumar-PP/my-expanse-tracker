import { shortMoney } from '../format.js'

/** The amounts that a chart is measured by, from the lowest step to the highest. */
export default function Gridlines({ steps }) {
  return steps.map((step) => (
    <span key={step} className="gridline" style={{ bottom: `${(step / steps.at(-1)) * 100}%` }} aria-hidden="true">{shortMoney(step)}</span>
  ))
}
