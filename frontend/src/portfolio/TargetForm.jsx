import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { amountIn, inUnits, money, numberIn, thisYear, UNITS } from '../format.js'
import { now, progressOf } from '../targets.js'
import DropDown from '../ui/DropDown.jsx'
import Field, { Note } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import Pills from '../ui/Pills.jsx'
import './portfolio.css'

const LAST_YEAR = 2100
const AT_ONCE = 10 // years to choose from
const USUALLY_AHEAD = 4 // years

/** Sets the target for this year or, with isLater, for a year of one's choice after it. The backend decides what is valid. */
export default function TargetForm({ profile, target, isLater, portfolio, onSaved, onCancel, onSessionEnded }) {
  const [year, setYear] = useState(target?.year ?? thisYear() + (isLater ? USUALLY_AHEAD : 0))
  const [typed, setTyped] = useState(target ? inUnits(target.amount) : { number: '', unit: 'lakhs' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const amount = amountIn(typed)

  /** Both answer with all the targets and their history as they are afterwards. */
  async function send(call, message) {
    setErrors({})
    setBusy(true)
    try {
      onSaved(await call(), message)
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this target. Try again in a moment.' })
    }
  }

  function submit(event) {
    event.preventDefault()
    send(() => api.saveTarget(profile.id, year, amount), { text: `Target for ${year}: ${money(amount)}` })
  }

  const remove = () => send(() => api.removeTarget(profile.id, target.year), { text: `Removed the target for ${target.year}`, icon: 'trash' })

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      {isLater && <YearChoice year={year} onChoose={setYear} error={errors.year} />}
      <Field
        label={`Worth at the end of ${year}`}
        className="target-worth"
        name="amount"
        value={typed.number}
        onChange={(event) => setTyped({ ...typed, number: numberIn(event.target.value) })}
        placeholder="0"
        inputMode="decimal"
        autoComplete="off"
        data-autofocus
        error={errors.amount}
      >
        <DropDown
          label="Thousands, lakhs or crores"
          options={UNITS}
          value={typed.unit}
          onChoose={(unit) => setTyped({ ...typed, unit })}
        />
      </Field>
      <p className="hint target-hint">
        {amount > 0 && <>That is <strong>{money(amount)}</strong>. </>}
        {hintFor({ year, amount }, portfolio)}
      </p>

      {(errors.form || (!isLater && errors.year)) && <p className="error" role="alert">{errors.form ?? errors.year}</p>}
      <div className="modal-actions">
        {target && (
          <button type="button" className="button delete" disabled={busy} onClick={remove}><Icon name="trash" /><span>Remove</span></button>
        )}
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>Save target</motion.button>
      </div>
    </form>
  )
}

/** What it takes to reach a target, while it is being typed. */
function hintFor(target, { worth, pace }) {
  if (!target.amount) return `You have ${money(Math.round(worth))} now.`
  const { toGo, perMonth, months } = progressOf(target, worth, pace, now())
  if (toGo === 0) return `You have ${money(Math.round(worth))} now, so you are there already.`
  return `It takes ${money(Math.ceil(perMonth))} ${months === 1 ? 'more this month' : 'a month from now on'}.`
}

function YearChoice({ year, onChoose, error }) {
  const [start, setStart] = useState(() => {
    const next = thisYear() + 1
    return next + Math.floor((year - next) / AT_ONCE) * AT_ONCE
  })
  const years = Array.from({ length: AT_ONCE }, (_, index) => start + index).filter((value) => value <= LAST_YEAR)
  return (
    <div className="year-choice">
      <div className="year-choice-head">
        <p>Year</p>
        <button type="button" className="round-button" aria-label="Earlier years" disabled={start <= thisYear() + 1} onClick={() => setStart(start - AT_ONCE)}>
          <span className="year-choice-back"><Icon name="chevron" /></span>
        </button>
        <button type="button" className="round-button" aria-label="Later years" disabled={start + AT_ONCE > LAST_YEAR} onClick={() => setStart(start + AT_ONCE)}>
          <Icon name="chevron" />
        </button>
      </div>
      <Pills label="Year" className="year-choices" options={years.map((value) => ({ value, label: value }))} value={year} onChoose={onChoose} />
      <Note error={error} />
    </div>
  )
}
