import { useState } from 'react'
import { money, MONTHS, shortMoney, today } from './format.js'

/** Round steps from zero to just above the highest month, such as 0, 20K, 40K, 60K. */
function axisTicks(highest) {
  const roughStep = highest / 4
  const power = 10 ** Math.floor(Math.log10(roughStep))
  const step = [1, 2, 2.5, 5, 10].map((size) => size * power).find((size) => size >= roughStep)
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step)
}

export default function MonthChart({ year, months, selected, onSelect }) {
  const [asTable, setAsTable] = useState(false)
  const highest = Math.max(...months)
  const ticks = axisTicks(highest)
  const top = ticks.at(-1)

  const nameOf = (index) => {
    const isThisMonth = today().startsWith(`${year}-${String(index + 1).padStart(2, '0')}`)
    return isThisMonth ? `${MONTHS[index]} so far` : MONTHS[index]
  }

  return (
    <section aria-labelledby="months-heading">
      <div className="section-heading">
        <h2 id="months-heading">Month by month</h2>
        <button type="button" className="link" onClick={() => setAsTable(!asTable)}>
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {asTable ? (
        <table className="month-table">
          <thead>
            <tr><th scope="col">Month</th><th scope="col" className="amount">Spent</th></tr>
          </thead>
          <tbody>
            {months.map((spent, index) => (
              <tr key={MONTHS[index]}><th scope="row">{nameOf(index)}</th><td className="amount">{money(spent)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="plot">
          {ticks.map((tick) => (
            <div key={tick} className="gridline" style={{ bottom: `${(tick / top) * 100}%` }} aria-hidden="true">
              <span>{shortMoney(tick)}</span>
            </div>
          ))}
          <div className={selected ? 'columns filtered' : 'columns'}>
            {months.map((spent, index) => (
              <button
                key={MONTHS[index]}
                type="button"
                className="column"
                aria-label={`${nameOf(index)}, ${money(spent)}`}
                aria-pressed={selected === index + 1}
                onClick={() => onSelect(selected === index + 1 ? null : index + 1)}
              >
                <span className="column-bar" style={{ height: `${(spent / top) * 100}%` }}>
                  {spent === highest && <span className="column-label">{shortMoney(spent)}</span>}
                  <span className="tooltip"><strong>{money(spent)}</strong> {nameOf(index)}</span>
                </span>
                <span className="column-name">{MONTHS[index].slice(0, 3)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
