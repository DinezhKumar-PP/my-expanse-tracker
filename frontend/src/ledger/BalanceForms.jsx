import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { amountFrom, money, today } from '../format.js'
import { sumOf } from '../insights.js'
import Field from '../ui/Field.jsx'
import { SOFT } from '../ui/motion.js'
import Pills from '../ui/Pills.jsx'
import '../entry/entry.css'

const CORRECTION = 'Balance corrected' // what the entry is called that a correction can add

/** Asks what was there before the first entry of a ledger. */
export function OpeningForm({ profile, opening, onSaved, onCancel, onSessionEnded }) {
  const { errors, busy, save } = useSaving(onSaved, onSessionEnded)

  function submit(event) {
    event.preventDefault()
    const typed = amountFrom(new FormData(event.currentTarget).get('amount'))
    save(() => api.setOpeningBalance(profile.id, typed), () => `Opening balance: ${money(typed)}`)
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      <p>What you had in cash and in the bank before your first entry. It is in every balance, but it does not count as income.</p>
      <AmountField label="Before your first entry you had" defaultValue={opening || ''} error={errors.amount} />
      <Buttons error={errors.form} busy={busy} onCancel={onCancel}>Save</Buttons>
    </form>
  )
}

/**
 * Asks how much there really is, and brings the ledger to that. The difference belongs to the opening balance if it was there
 * before the first entry. Otherwise it is written down as an entry of today. The ledger says inHand, and began with opening.
 */
export function CorrectForm({ profile, inHand, opening, onSaved, onCancel, onSessionEnded }) {
  const { errors, busy, save } = useSaving(onSaved, onSessionEnded)
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState(null) // where the difference belongs. Null as long as that is up to the form.
  const real = amountFrom(typed)
  const difference = real === null ? 0 : sumOf([Number(real), -inHand])
  const amount = Math.abs(difference)
  const places = placesFor(difference, opening)
  const place = places.find(({ value }) => value === chosen) ?? places[0]

  function submit(event) {
    event.preventDefault()
    save(() => {
      if (place.value === 'opening') return api.setOpeningBalance(profile.id, sumOf([opening, difference]))
      const isIncome = place.value === 'income'
      return api.saveEntry(profile.id, place.value, undefined, {
        description: CORRECTION, amount, [api.DATE_FIELDS[place.value]]: today(), ...(isIncome ? {} : { category: 'OTHER' }),
      })
    }, () => `Balance corrected to ${money(real)}`)
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      <p>
        Your ledger says {inHand < 0 ? `you are ${money(-inHand)} short` : `you have ${money(inHand)}`}. Count your cash and what is
        in the bank. Savings and investments don’t belong here.
      </p>
      <AmountField label="You really have" value={typed} onChange={(event) => setTyped(event.target.value)} error={errors.amount} />
      <AnimatePresence initial={false}>
        {real !== null && (
          <motion.div
            className="folding"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SOFT}
          >
            {difference === 0 ? <p className="hint meaning">Your ledger says the same, so there is nothing to correct.</p> : (
              <>
                <Pills
                  label="Where the difference belongs"
                  className="entry-types"
                  options={places.map(({ value, label }) => ({ value, label }))}
                  value={place.value}
                  onChoose={setChosen}
                />
                <p className="hint meaning">
                  <strong>{money(amount)} {difference > 0 ? 'more' : 'less'}.</strong> {place.meaning(money(sumOf([opening, difference])))}
                </p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <Buttons error={errors.form} busy={busy || difference === 0} onCancel={onCancel}>Correct balance</Buttons>
    </form>
  )
}

/** Where a difference can belong, the likeliest place first. What was there at the beginning can't be less than nothing. */
function placesFor(difference, opening) {
  const atTheStart = {
    value: 'opening',
    label: difference > 0 ? 'Had it before' : 'Started with less',
    meaning: (becomes) => `Your opening balance becomes ${becomes}. That is what you had before your first entry.`,
  }
  if (difference > 0) {
    return [atTheStart, { value: 'income', label: 'Came in', meaning: () => `It is written down as income of today, called “${CORRECTION}”.` }]
  }
  const spent = { value: 'expense', label: 'Spent', meaning: () => `It is written down as spent today, called “${CORRECTION}”.` }
  return opening + difference >= 0 ? [spent, atTheStart] : [spent]
}

/** Sends a form. The message is only made once that has worked. */
function useSaving(onSaved, onSessionEnded) {
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  async function save(call, message) {
    setErrors({})
    setBusy(true)
    try {
      await call()
      onSaved({ text: message() })
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (error.status === 404) setErrors({ form: 'You can’t write in this joint profile any more.' })
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this. Try again in a moment.' })
    }
  }

  return { errors, busy, save }
}

function AmountField(props) {
  return (
    <Field className="amount-field" before="₹" name="amount" placeholder="0" inputMode="decimal" autoComplete="off" data-autofocus {...props} />
  )
}

function Buttons({ error, busy, onCancel, children }) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>{children}</motion.button>
      </div>
    </>
  )
}
