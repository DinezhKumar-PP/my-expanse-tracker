import { useState } from 'react'
import * as api from './api.js'
import Field from './Field.jsx'
import { today } from './format.js'

/** Adds an expense or income, or edits the entry it is given. The backend decides what is valid. */
export default function EntryForm({ type, entry, categories, onSaved, onCancel, onSessionEnded }) {
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const isIncome = type === 'income'
  const dateField = api.DATE_FIELDS[type]

  async function submit(event) {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    const amount = form.amount.replace(/[₹,\s]/g, '') // accept "₹1,24,000"
    const details = {
      description: form.description,
      amount: /^\d+(\.\d+)?$/.test(amount) ? amount : null,
      [dateField]: form[dateField] || null,
    }
    if (!isIncome) details.category = form.category || null

    setErrors({})
    setBusy(true)
    try {
      onSaved(await api.saveEntry(type, entry?.id, details))
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (error.status === 404) setErrors({ form: 'This entry no longer exists. Close this and reload the page.' })
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this entry. Try again in a moment.' })
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field
        label="Description"
        name="description"
        defaultValue={entry?.description}
        maxLength={140}
        autoComplete="off"
        hint={isIncome ? 'Such as salary, a refund, or the money you start with' : undefined}
        error={errors.description}
      />
      <div className="field-row">
        <Field label="Amount (₹)" name="amount" defaultValue={entry?.amount} inputMode="decimal" autoComplete="off" error={errors.amount} />
        <Field label="Date" name={dateField} type="date" min="2000-01-01" max="2100-12-31" defaultValue={entry?.date ?? today()} error={errors[dateField]} />
      </div>
      {!isIncome && (
        <Field label="Category" name="category" as="select" defaultValue={entry?.category ?? ''} error={errors.category}>
          <option value="" disabled>Choose one</option>
          {categories.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </Field>
      )}

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button" disabled={busy}>{entry ? 'Save changes' : isIncome ? 'Add income' : 'Add expense'}</button>
      </div>
    </form>
  )
}
