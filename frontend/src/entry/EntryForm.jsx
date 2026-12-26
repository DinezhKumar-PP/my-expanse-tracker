import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { amountFrom } from '../format.js'
import { nameOfMonth, startOf } from '../monthly.js'
import DatePicker, { MonthPicker } from '../ui/DatePicker.jsx'
import DropDown from '../ui/DropDown.jsx'
import Field, { Note } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SOFT } from '../ui/motion.js'
import Pills from '../ui/Pills.jsx'
import './entry.css'

const INCOME = { value: 'income', label: 'Came in' }
const TYPES = [{ value: 'expense', label: 'Spent' }, { value: 'investment', label: 'Invested' }]
const DIRECTIONS = [{ value: 'investment', label: 'Put in' }, { value: 'withdrawal', label: 'Taken out' }]
const PERSON = { expense: 'Spent by', investment: 'Invested by', withdrawal: 'Taken out by', income: 'Received by' }
const LONG_NAME = 14 // letters. On a phone, the field for a person has a line of its own when a name is longer.

const EXAMPLES = {
  income: 'Such as salary, a refund, or the money you start with',
  investment: 'Such as a SIP, a fixed deposit, shares or gold',
  withdrawal: 'Such as fund units you sold, or a deposit that ended',
  other: 'Say what it was, such as a gift or a repair',
}
const MEANINGS = {
  investment: 'It is still your money, so it counts as kept and not as spent.',
  withdrawal: 'It goes back to your cash. It does not count as income, because you kept it before.',
}

/**
 * Adds an entry, which starts with the given date, or edits the one it is given. In a joint profile it can be anyone's who is
 * in it. An expense can come back every month, which isMonthly has chosen already. The backend decides what is valid.
 */
export default function EntryForm({
  profile, people, username, type, entry, date, isMonthly = false, categories, onType, onSaved, onDelete, onGone, onCancel,
  onSessionEnded,
}) {
  const [category, setCategory] = useState(entry?.type === 'expense' ? entry.category : null)
  const [by, setBy] = useState(entry?.by ?? username)
  const [day, setDay] = useState(entry?.date ?? date)
  const [monthly, setMonthly] = useState(isMonthly)
  const [until, setUntil] = useState(null) // the last month of a monthly expense. Null if there is no end.
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const personId = useId()
  const isOther = type === 'expense' && category === 'OTHER'
  const isMove = type === 'investment' || type === 'withdrawal'
  const dateField = api.DATE_FIELDS[type]
  const choices = people.includes(by) ? people : [by, ...people] // someone who left keeps their entries
  const isShared = choices.length > 1

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const { description, amount } = Object.fromEntries(new FormData(form))
    const details = { description, amount: amountFrom(amount), [dateField]: day }
    const comesBack = type === 'expense' && monthly
    if (type === 'expense') details.category = category
    if (comesBack) Object.assign(details, { monthly, until })
    if (isShared) details.by = by

    setErrors({})
    setBusy(true)
    try {
      onSaved(await api.saveEntry(profile.id, type, entry?.id, details), comesBack)
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (error.status === 404) {
        setErrors({ form: entry ? 'This entry was deleted meanwhile, so it can’t be changed.' : 'You can’t write in this joint profile any more.' })
        onGone()
      } else if (Object.keys(error.errors ?? {}).length > 0) {
        flushSync(() => setErrors(error.errors))
        form.querySelector('[aria-invalid]')?.focus() // it can be out of sight on a phone
      } else setErrors({ form: 'Couldn’t save this entry. Try again in a moment.' })
    }
  }

  function choose(next) {
    setErrors({})
    onType(next)
  }

  function chooseDay(next) {
    setDay(next)
    if (until && until < next.slice(0, 7)) setUntil(null)
  }

  function chooseCategory(code) {
    setErrors({ ...errors, category: undefined, description: undefined }) // the description may not be needed any more
    setCategory(code)
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      {/* Income is kept apart from the rest, so an entry that is there already can't become income, or stop being it. */}
      {entry?.type !== 'income' && (
        <Pills
          label="Kind of entry"
          className="entry-types"
          options={entry ? TYPES : [...TYPES, INCOME]}
          value={isMove ? 'investment' : type}
          onChoose={choose}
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
      <div className={isShared ? `field-row shared ${choices.some((name) => name.length > LONG_NAME) ? 'long' : ''}` : 'field-row'}>
        <Field
          label={type === 'expense' && !isOther ? 'Description (optional)' : 'Description'}
          name="description"
          defaultValue={entry?.description}
          maxLength={140}
          autoComplete="off"
          hint={EXAMPLES[isOther ? 'other' : type]}
          error={errors.description}
        />
        {isShared && (
          <div className="field">
            <label htmlFor={personId}>{PERSON[type]}</label>
            <DropDown
              id={personId}
              label={PERSON[type]}
              options={choices.map((name) => ({ value: name, label: name }))}
              value={by}
              onChoose={setBy}
            />
            <Note error={errors.by} />
          </div>
        )}
        <DatePicker label="Date" value={day} onChange={chooseDay} error={errors[dateField]} />
      </div>
      <AnimatePresence initial={false}>
        {type === 'expense' && (
          <Folding key="categories">
            <CategoryPicker categories={categories} chosen={category} onChoose={chooseCategory} error={errors.category} />
            <Pills
              label="How often"
              className="entry-types how-often"
              options={[{ value: false, label: `Only ${nameOfMonth(day)}` }, { value: true, label: 'Every month' }]}
              value={monthly}
              onChoose={setMonthly}
            />
            <AnimatePresence initial={false}>
              {monthly && (
                <Folding key="until">
                  <div className="until">
                    <MonthPicker label="Until" value={until} none="No end" first={day.slice(0, 7)} onChange={setUntil} error={errors.until} />
                    <p className="hint">{whatFollows(day, until)}</p>
                  </div>
                </Folding>
              )}
            </AnimatePresence>
          </Folding>
        )}
        {isMove && (
          <Folding key="direction">
            <Pills label="Direction" className="entry-types" options={DIRECTIONS} value={type} onChoose={choose} />
            <p className="hint meaning">{MEANINGS[type]}</p>
          </Folding>
        )}
      </AnimatePresence>

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        {onDelete && (
          <button type="button" className="button delete" onClick={onDelete}><Icon name="trash" /><span>Delete</span></button>
        )}
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>
          {entry ? 'Save changes' : `Add ${type}`}
        </motion.button>
      </div>
    </form>
  )
}

/** What it means for the months that an expense comes back in. */
function whatFollows(day, until) {
  const first = day.slice(0, 7)
  const { paidUntil, next } = startOf(day, until)
  const reminders = next && `From ${nameOfMonth(next)} on, a reminder waits for you every month until you mark it as paid.`
  if (!paidUntil) return reminders
  const paid = paidUntil === first
    ? `${nameOfMonth(first)} counts as paid.`
    : `${nameOfMonth(first)} to ${nameOfMonth(paidUntil)} count as paid.`
  return next ? `${paid} ${reminders}` : paid
}

/** A part of the form that only one kind of entry has. */
function Folding({ children }) {
  return (
    <motion.div
      className="folding"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={SOFT}
    >
      {children}
    </motion.div>
  )
}

function CategoryPicker({ categories, chosen, onChoose, error }) {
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
            <input type="radio" name="category" value={code} checked={code === chosen} onChange={() => onChoose(code)} />
            <img src={lookOf(code).icon} alt="" />
            <span>{label}</span>
          </motion.label>
        ))}
      </div>
      <Note id={id} error={error} />
    </fieldset>
  )
}
