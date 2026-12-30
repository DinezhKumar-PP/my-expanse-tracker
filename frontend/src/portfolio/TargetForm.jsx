import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { amountIn, inUnits, money, thisYear } from '../format.js'
import { arrivalInWords, earlyInWords, monthAfter, now, progressOf, USUALLY_AHEAD } from '../targets.js'
import Icon from '../ui/Icon.jsx'
import UnitField from './UnitField.jsx'
import YearChoice from './YearChoice.jsx'
import './portfolio.css'

const LAST_YEAR = 2100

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
      {isLater && <YearChoice first={thisYear() + 1} last={LAST_YEAR} year={year} onChoose={setYear} error={errors.year} />}
      <UnitField label={`Worth at the end of ${year}`} name="amount" value={typed} onChange={setTyped} error={errors.amount} data-autofocus />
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

/** What it takes to reach a target, and when that is likely to be, while it is being typed. */
function hintFor(target, { worth, pace }) {
  const today = now()
  if (!target.amount) return `You have ${money(Math.round(worth))} now.`
  const { toGo, perMonth, months, ways } = progressOf(target, worth, pace, today)
  if (toGo === 0) return `You have ${money(Math.round(worth))} now, so you are there already.`
  const needed = `It takes ${money(Math.ceil(perMonth))} ${months === 1 ? 'more this month' : 'a month from now on'}.`
  const way = ways.find(({ after }) => after !== null)
  if (!way) return needed
  const how = way.kind === 'invested' ? 'With what you usually invest' : 'If you invest all that you usually keep'
  return `${needed} ${how}, you are there ${arrivalInWords(monthAfter(today, way.after), today)}, ${earlyInWords(way.early)}.`
}
