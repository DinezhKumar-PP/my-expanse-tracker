import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { amountIn, inUnits, money, thisYear } from '../format.js'
import { outcomeOf, percentInWords, percentOf } from '../targets.js'
import Icon from '../ui/Icon.jsx'
import UnitField from './UnitField.jsx'
import YearChoice from './YearChoice.jsx'
import './portfolio.css'

const FIRST_YEAR = 2000
const NOTHING_YET = { number: '', unit: 'lakhs' }

/**
 * What the target of a year that is over was, and what the investments were worth at its end. past is the year to change, or
 * null to add another one than those that are taken. worthIn tells what is known about a year, or null.
 */
export default function PastYearForm({ profile, past, taken, worthIn, onSaved, onDelete, onCancel, onSessionEnded }) {
  const lastYear = thisYear() - 1
  const [year, setYear] = useState(() => past?.year ?? latestFree(lastYear, taken))
  const [target, setTarget] = useState(past ? inUnits(past.amount) : NOTHING_YET)
  const [typedWorth, setTypedWorth] = useState(null) // null until someone has typed one
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const known = past ? past.worth : worthIn(year)
  const reached = typedWorth ?? (known === null ? NOTHING_YET : inUnits(known))
  const amount = amountIn(target)
  const worth = amountIn(reached)

  async function submit(event) {
    event.preventDefault()
    setErrors({})
    setBusy(true)
    try {
      const { verdict } = outcomeOf(amount, worth)
      onSaved(await api.savePastTarget(profile.id, year, amount, worth), { text: `${year}: ${verdict.toLowerCase()}, ${money(worth)} of ${money(amount)}` })
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this year. Try again in a moment.' })
    }
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      {!past && <YearChoice first={FIRST_YEAR} last={lastYear} countsBack taken={taken} year={year} onChoose={setYear} error={errors.year} />}
      <UnitField label={`Your target for ${year}`} name="amount" value={target} onChange={setTarget} error={errors.amount} data-autofocus />
      <UnitField label={`Worth at the end of ${year}`} name="worth" value={reached} onChange={setTypedWorth} error={errors.worth} />
      <p className="hint target-hint">{hintFor(amount, worth)}</p>

      {(errors.form || (past && errors.year)) && <p className="error" role="alert">{errors.form ?? errors.year}</p>}
      <div className="modal-actions">
        {past && (
          <button type="button" className="button delete" disabled={busy} onClick={onDelete}><Icon name="trash" /><span>Delete</span></button>
        )}
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>{past ? 'Save changes' : 'Add year'}</motion.button>
      </div>
    </form>
  )
}

function latestFree(lastYear, taken) {
  let year = lastYear
  while (taken.includes(year) && year > FIRST_YEAR) year--
  return year
}

/** What the two amounts come down to, while they are being typed. */
function hintFor(amount, worth) {
  if (!amount || worth === null) return 'Count what your investments were worth on 31 December, with the cash at your brokers.'
  const { share, verdict } = outcomeOf(amount, worth)
  return <><strong>{money(worth)}</strong> of <strong>{money(amount)}</strong> is {percentInWords(percentOf(share))}: {verdict.toLowerCase()}.</>
}
