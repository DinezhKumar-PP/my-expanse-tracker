import { useState } from 'react'
import * as api from './api.js'
import { fullDate, money } from './format.js'

export default function DeleteExpense({ expense, onDeleted, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setFailed(false)
    setBusy(true)
    try {
      await api.deleteExpense(expense.id)
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      if (error.status !== 404) { // 404: it is already gone, which is what was asked for
        setBusy(false)
        return setFailed(true)
      }
    }
    onDeleted(expense)
  }

  return (
    <>
      <p>
        {expense.description}, {money(expense.amount)} on {fullDate(expense)}. This can’t be undone.
      </p>
      {failed && <p className="error" role="alert">Couldn’t delete this expense. Try again in a moment.</p>}
      <div className="modal-actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button type="button" className="button danger" disabled={busy} onClick={confirm}>Delete expense</button>
      </div>
    </>
  )
}
