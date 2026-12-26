import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import Field from '../ui/Field.jsx'

/** Creates a joint profile or, when it is given one, renames that. */
export default function NameForm({ profile, onSaved, onCancel, onSessionEnded }) {
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name').trim()
    setErrors({})
    setBusy(true)
    try {
      onSaved(await (profile ? api.renameProfile(profile.id, name) : api.createProfile(name)), name)
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t save this name. Try again in a moment.' })
    }
  }

  return (
    <form className="entry-form" onSubmit={submit} noValidate>
      {!profile && (
        <p>
          A ledger you keep together with others. You invite them by username, and once they accept, everyone in it can add,
          change and delete entries. Your own ledger stays private.
        </p>
      )}
      <Field
        label="Name"
        name="name"
        defaultValue={profile?.name}
        maxLength={40}
        autoComplete="off"
        hint="Such as Home, Our flat or Goa trip"
        data-autofocus
        error={errors.name}
      />
      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>{profile ? 'Save name' : 'Create'}</motion.button>
      </div>
    </form>
  )
}
