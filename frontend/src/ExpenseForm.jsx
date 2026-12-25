import { useState } from 'react'
import * as api from './api.js'
import Field from './Field.jsx'
import { today } from './format.js'

/** Adds a new expense, or edits the one it is given. The backend decides what is valid. */
export default function ExpenseForm({ expense, categories, onSaved, onCancel, onSessionEnded }) {
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    const amount = form.amount.replace(/[₹,\s]/g, '') // accept "₹1,24,000"
    const details = {
      description: form.description,
      amount: /^\d+(\.\d+)?$/.test(amount) ? amount : null,
      category: form.category || null,
      spentOn: form.spentOn || null,
    }

    setErrors({})
    setBusy(true)
    try {
      onSaved(expense ? await api.updateExpense(expense.id, details) : await api.addExpense(details))
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (error.status === 404) setErrors({ form: 'This expense no longer exists. Close this and reload the page.' })
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this expense. Try again in a moment.' })
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Description" name="description" defaultValue={expense?.description} maxLength={140} autoComplete="off" error={errors.description} />
      <div className="field-row">
        <Field label="Amount (₹)" name="amount" defaultValue={expense?.amount} inputMode="decimal" autoComplete="off" error={errors.amount} />
        <Field label="Date" name="spentOn" type="date" min="2000-01-01" max="2100-12-31" defaultValue={expense?.spentOn ?? today()} error={errors.spentOn} />
      </div>
      <Field label="Category" name="category" as="select" defaultValue={expense?.category ?? ''} error={errors.category}>
        <option value="" disabled>Choose one</option>
        {categories.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
      </Field>

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button" disabled={busy}>{expense ? 'Save changes' : 'Add expense'}</button>
      </div>
    </form>
  )
}
