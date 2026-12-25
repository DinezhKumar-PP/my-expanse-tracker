import { useState } from 'react'
import * as api from './api.js'
import { fullDate, money } from './format.js'

export default function DeleteEntry({ entry, onDeleted, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setFailed(false)
    setBusy(true)
    try {
      await api.deleteEntry(entry)
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      if (error.status !== 404) { // 404: it is already gone, which is what was asked for
        setBusy(false)
        return setFailed(true)
      }
    }
    onDeleted(entry)
  }

  return (
    <>
      <p>
        {entry.description}, {money(entry.amount)} on {fullDate(entry)}. This can’t be undone.
      </p>
      {failed && <p className="error" role="alert">Couldn’t delete this {entry.type}. Try again in a moment.</p>}
      <div className="modal-actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button type="button" className="button danger" disabled={busy} onClick={confirm}>Delete {entry.type}</button>
      </div>
    </>
  )
}
