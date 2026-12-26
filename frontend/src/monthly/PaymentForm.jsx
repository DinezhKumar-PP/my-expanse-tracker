import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { amountFrom, fullDate, money, MONTHS } from '../format.js'
import { titleOf } from '../ledger.js'
import { nameOfMonth, periodOf, whenOf } from '../monthly.js'
import Field from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import Pills from '../ui/Pills.jsx'
import '../entry/entry.css'
import './monthly.css'

/**
 * One month of a monthly expense: to change its amount, which has the focus with isAdjusting, and to mark it as paid. After
 * that it can only be marked as not paid, which makes it a reminder again. onDone gets a message about what has changed.
 */
export default function PaymentForm({
  profile, payment, isAdjusting, labels, withNames, onDone, onStop, onClose, onSessionEnded,
}) {
  const { item, month, amount, date, state } = payment
  const [andLater, setAndLater] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const title = titleOf(item, labels)
  const goesOn = !item.lastMonth || item.lastMonth > month
  const name = MONTHS[periodOf(month).month - 1]

  async function send(call, message) {
    setErrors({})
    setBusy(true)
    try {
      await call()
      onDone(message)
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (error.status === 404) setErrors({ form: 'This was stopped meanwhile, so it can’t be changed.' })
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this. Try again in a moment.' })
    }
  }

  /** Two buttons send the form: one saves the amount, and the other one also marks the month as paid. */
  function submit(event) {
    event.preventDefault()
    const typed = amountFrom(new FormData(event.currentTarget).get('amount'))
    const isPaid = event.nativeEvent.submitter?.value === 'paid'
    send(async () => {
      if (andLater || !isPaid) await api.adjustMonth(profile.id, item.id, month, typed, andLater)
      if (isPaid) await api.payMonth(profile.id, item.id, month, typed)
    }, { text: isPaid ? `Paid ${title}, ${money(typed)}` : `${title}, ${money(typed)} ${andLater ? 'from' : 'in'} ${nameOfMonth(month)}${andLater ? ' on' : ''}` })
  }

  const about = (
    <p className="payment-about">
      <img src={lookOf(item.category).icon} alt="" />
      <span>
        <strong data-state={state}>{state === 'paid' ? `Paid on ${fullDate({ date })}` : whenOf(payment)}</strong>
        {[item.description && labels[item.category], withNames && item.by].filter(Boolean).join('\u00a0· ')}
      </span>
    </p>
  )
  const stop = <button type="button" className="button stop" aria-label={`Stop ${title}`} onClick={onStop}>Stop</button>

  if (state === 'paid') {
    return (
      <div className="entry-form payment-form">
        {about}
        <p className="paid-amount">{money(amount)}</p>
        <p className="hint">{nameOfMonth(month)} is paid, so it can’t be changed. If something is wrong, mark it as not paid first.</p>
        {errors.form && <p className="error" role="alert">{errors.form}</p>}
        <div className="modal-actions">
          {goesOn && stop}
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => send(() => api.takeBackPayment(profile.id, item.id, month), { text: `${title} is not paid in ${nameOfMonth(month)}`, icon: 'refresh' })}
          >
            Mark as not paid
          </button>
          <button type="button" className="button warm" data-autofocus onClick={onClose}>Close</button>
        </div>
      </div>
    )
  }

  const isAhead = state === 'ahead'
  return (
    <form className="entry-form payment-form" onSubmit={submit} noValidate>
      {about}
      <Field
        label={`${isAhead ? 'Estimate' : 'Amount'} for ${nameOfMonth(month)}`}
        className="amount-field"
        before="₹"
        name="amount"
        defaultValue={amount}
        placeholder="0"
        inputMode="decimal"
        autoComplete="off"
        data-autofocus={isAdjusting ? '' : undefined}
        error={errors.amount}
      />
      <div>
        {goesOn && (
          <Pills
            label="Which months"
            className="entry-types"
            options={[{ value: false, label: `Only ${name}` }, { value: true, label: 'From then on' }]}
            value={andLater}
            onChoose={setAndLater}
          />
        )}
        <p className="hint meaning">
          {andLater ? `The months after ${name} change as well, except those that are paid.` : 'Enter 0 if there is nothing to pay in this month.'}
        </p>
      </div>
      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        {stop}
        <motion.button className={isAhead ? 'button warm' : 'button'} value="adjusted" disabled={busy} whileTap={{ scale: 0.95 }}>Save</motion.button>
        <motion.button
          className={isAhead ? 'button' : 'button warm'}
          value="paid"
          disabled={busy}
          whileTap={{ scale: 0.95 }}
          data-autofocus={isAdjusting ? undefined : ''}
        >
          <Icon name="check" />Mark as paid
        </motion.button>
      </div>
    </form>
  )
}
