import { useState } from 'react'
import { Note } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import Pills from '../ui/Pills.jsx'

const AT_ONCE = 10 // years to choose from

/**
 * The years from first to last, ten at a time. They are counted from the first one or, with countsBack, from the last. Those
 * that are taken can't be chosen.
 */
export default function YearChoice({ first, last, countsBack, taken = [], year, onChoose, error }) {
  const [start, setStart] = useState(() => (countsBack
    ? last + 1 - AT_ONCE * Math.ceil((last + 1 - year) / AT_ONCE)
    : first + AT_ONCE * Math.floor((year - first) / AT_ONCE)))
  const years = Array.from({ length: AT_ONCE }, (_, index) => start + index).filter((value) => value >= first && value <= last)
  return (
    <div className="year-choice">
      <div className="year-choice-head">
        <p>Year</p>
        <button type="button" className="round-button" aria-label="Earlier years" disabled={start <= first} onClick={() => setStart(start - AT_ONCE)}>
          <span className="year-choice-back"><Icon name="chevron" /></span>
        </button>
        <button type="button" className="round-button" aria-label="Later years" disabled={start + AT_ONCE > last} onClick={() => setStart(start + AT_ONCE)}>
          <Icon name="chevron" />
        </button>
      </div>
      <Pills
        label="Year"
        className="year-choices"
        options={years.map((value) => ({ value, label: value, disabled: taken.includes(value) }))}
        value={year}
        onChoose={onChoose}
      />
      <Note error={error} />
    </div>
  )
}
