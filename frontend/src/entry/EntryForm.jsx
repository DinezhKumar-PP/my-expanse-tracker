import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { today } from '../format.js'
import DatePicker from '../ui/DatePicker.jsx'
import Field, { Note } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SOFT } from '../ui/motion.js'
import Pills from '../ui/Pills.jsx'
import './entry.css'

const TYPES = [{ value: 'expense', label: 'Went out' }, { value: 'income', label: 'Came in' }]

/** Adds an expense or income, or edits the entry it is given. The backend decides what is valid. */
export default function EntryForm({ type, entry, categories, onType, onSaved, onDelete, onCancel, onSessionEnded }) {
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
      [dateField]: form.date,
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
    <form className="entry-form" onSubmit={submit} noValidate>
      {!entry && (
        <Pills
          label="Kind of entry"
          className="entry-types"
          options={TYPES}
          value={type}
          onChoose={(next) => {
            setErrors({})
            onType(next)
          }}
        />
      )}
      <Field
        label="Amount"
        className="amount-field"
        before="₹"
        name="amount"
        defaultValue={entry?.amount}
        placeholder="0"
        inputMode="decimal"
        autoComplete="off"
        data-autofocus
        error={errors.amount}
      />
      <div className="field-row">
        <Field
          label="Description"
          name="description"
          defaultValue={entry?.description}
          maxLength={140}
          autoComplete="off"
          hint={isIncome ? 'Such as salary, a refund, or the money you start with' : undefined}
          error={errors.description}
        />
        <DatePicker label="Date" name="date" defaultValue={entry?.date ?? today()} error={errors[dateField]} />
      </div>
      <AnimatePresence initial={false}>
        {!isIncome && (
          <motion.div
            key="categories"
            className="folding"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SOFT}
          >
            <CategoryPicker categories={categories} chosen={entry?.category} error={errors.category} />
          </motion.div>
        )}
      </AnimatePresence>

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        {onDelete && (
          <button type="button" className="button delete" onClick={onDelete}><Icon name="trash" /><span>Delete</span></button>
        )}
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>
          {entry ? 'Save changes' : isIncome ? 'Add income' : 'Add expense'}
        </motion.button>
      </div>
    </form>
  )
}

function CategoryPicker({ categories, chosen, error }) {
  const id = useId()
  return (
    <fieldset className="category-picker" aria-describedby={error ? id : undefined}>
      <legend>Category</legend>
      <div className="category-choices">
        {categories.map(({ code, label }, index) => (
          <motion.label
            key={code}
            initial={{ opacity: 0, scale: 0.5, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ ...BOUNCY, delay: 0.12 + index * 0.025 }}
          >
            <input type="radio" name="category" value={code} defaultChecked={code === chosen} />
            <img src={lookOf(code).icon} alt="" />
            <span>{label}</span>
          </motion.label>
        ))}
      </div>
      <Note id={id} error={error} />
    </fieldset>
  )
}
