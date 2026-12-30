import { motion } from 'motion/react'
import { money, MONTHS, signed } from '../format.js'
import { earlyInWords, monthAfter } from '../targets.js'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'

const NAMES = { invested: 'With what you invest', kept: 'With all you keep' }
const RUN = { duration: 1.3, ease: [0.16, 0.9, 0.25, 1] } // together with the dates, which count up in a Counter

/**
 * When a target is likely to be reached: with what is usually invested in a month, and if all that is usually kept was invested.
 * children: where these averages come from, or what to do if they lead nowhere
 */
export default function Estimate({ year, progress: { months, perMonth, ways }, today, children }) {
  const nameOf = (after) => {
    const { year, month } = monthAfter(today, after)
    return after === 0 ? 'This month' : `${MONTHS[month - 1]} ${year}`
  }
  return (
    <div className="estimate">
      <p className="estimate-head">{ways.some(({ after }) => after !== null) ? 'Estimated to be reached' : 'No estimate yet'}</p>
      <Way months={months} ways={ways} />
      <dl>
        {ways.map(({ after, early, ...way }) => (after === null
          ? <With key={way.kind} {...way} note={whyNot(way)}>No date</With>
          : <With key={way.kind} {...way} note={earlyInWords(early)}><Counter value={after} format={nameOf} /></With>))}
        <div data-way="target">
          <dt>
            <Icon name="flag" />Your target
            {' '}<span className="estimate-more">{money(Math.ceil(perMonth))} needed {months === 1 ? 'this month' : 'a month'}</span>
          </dt>
          <dd>{`${MONTHS[11]} ${year}`}</dd>
        </div>
      </dl>
      <p className="note">{children}</p>
    </div>
  )
}

/** What the investments are likely to be worth at the end of a year that has no target. ways: as waysUntil gives them */
export function EstimateFor({ year, worth, ways, children }) {
  return (
    <div className="estimate">
      <p className="estimate-head">Estimated for the end of {year}</p>
      <dl>
        {ways.map(({ expected, ...way }) => {
          const more = Math.round(expected) - Math.round(Math.max(0, worth))
          const note = more > 0 ? `${money(more)} more` : 'as much as today'
          return <With key={way.kind} {...way} note={way.usual > 0 ? note : whyNot(way)}><Counter value={Math.round(expected)} /></With>
        })}
      </dl>
      <p className="note">{children}</p>
    </div>
  )
}

/** One of the two averages, and where it leads. */
function With({ kind, usual, note, children }) {
  return (
    <div data-way={kind}>
      <dt>{NAMES[kind]} <span className="estimate-more">{signed(Math.round(usual))} a month</span></dt>
      <dd>{children} <span className="estimate-more">{note}</span></dd>
    </div>
  )
}

function whyNot({ kind, usual }) {
  if (usual > 0) return 'over 50 years away'
  if (kind === 'invested') return usual < 0 ? 'more was taken out' : 'nothing invested yet'
  return usual < 0 ? 'more spent than came in' : 'nothing kept yet'
}

/**
 * From today to the flag at the end of the target's year, and beyond it if the target is reached later. Like on any long way, what
 * is far away looks closer together. So there is room for a flag in a month and a dot in ten years.
 */
function Way({ months, ways }) {
  const ends = ways.filter(({ after }) => after !== null).map(({ kind, after }) => ({ kind, months: after + 1 }))
  const length = Math.max(months, ...ends.map((end) => end.months))
  const placeOf = (count) => `${Math.sqrt(count / length) * 100}%`
  return (
    <div className="way" aria-hidden="true">
      <span className="way-lights" />
      <span className="way-flag" style={{ left: placeOf(months) }}><Icon name="flag" /></span>
      {ends.map((end) => (
        <motion.span
          key={end.kind}
          className="way-end"
          data-way={end.kind}
          initial={{ left: '0%' }}
          animate={{ left: placeOf(end.months) }}
          transition={RUN}
        />
      ))}
    </div>
  )
}
