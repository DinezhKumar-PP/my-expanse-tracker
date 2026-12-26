import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import Field from '../ui/Field.jsx'

/**
 * Changes the password of whoever is logged in. The backend decides whether the new one is good enough. It logs out all other
 * devices and stops their reminders, so it has to know the name of this one.
 */
export default function Password({ user, device, onChanged, onCancel, onSessionEnded }) {
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const { currentPassword, newPassword, repeated } = Object.fromEntries(new FormData(event.currentTarget))
    // There is no way back in after a slip of the finger, so the new password is typed twice.
    if (repeated !== newPassword) return setErrors({ repeated: 'This isn’t the same as the new password' })

    setErrors({})
    setBusy(true)
    try {
      await api.changePassword({ currentPassword, newPassword, device })
      onChanged()
    } catch (error) {
      setBusy(false)
      if (error.status === 401) onSessionEnded()
      else if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else setErrors({ form: 'Couldn’t change your password. Try again in a moment.' })
    }
  }

  return (
    <form className="options-form" onSubmit={submit} noValidate>
      {/* tells the browser's password manager which login it should update */}
      <input type="text" name="email" autoComplete="username" value={user.email} readOnly hidden />
      <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" error={errors.currentPassword} />
      <Field
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters"
        error={errors.newPassword}
      />
      <Field label="New password again" name="repeated" type="password" autoComplete="new-password" error={errors.repeated} />

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
        <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>Change password</motion.button>
      </div>
    </form>
  )
}
