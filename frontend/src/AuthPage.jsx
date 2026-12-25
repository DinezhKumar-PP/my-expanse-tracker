import { useState } from 'react'
import * as api from './api.js'
import Field from './Field.jsx'
import { thisYear } from './format.js'

// Only set by .env.development, so the demo button never reaches a production build.
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD

export default function AuthPage({ notice, onLogin }) {
  const [signingUp, setSigningUp] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  async function attempt(action) {
    setErrors({})
    setBusy(true)
    try {
      onLogin(await action())
    } catch (error) {
      setBusy(false)
      if (error.status === 401) {
        setErrors({ form: 'That email and password don’t match. Check both and try again.' })
      } else if (Object.keys(error.errors ?? {}).length > 0) {
        setErrors(error.errors)
      } else {
        setErrors({ form: 'The server isn’t responding. Try again in a moment.' })
      }
    }
  }

  function submit(event) {
    event.preventDefault()
    const { name, email, password } = Object.fromEntries(new FormData(event.currentTarget))
    attempt(async () => {
      if (signingUp) await api.register({ name, email, password })
      return api.login(email, password)
    })
  }

  function switchMode() {
    setSigningUp(!signingUp)
    setErrors({})
  }

  return (
    <div className="auth">
      <div className="auth-cover">
        <div>
          <p className="auth-title">Expense Tracker</p>
          <p>Your spending, year by year.</p>
        </div>
        <p className="auth-year" aria-hidden="true">{thisYear()}</p>
      </div>

      <main className="auth-main">
        <form onSubmit={submit}>
          <h1>{signingUp ? 'Create your account' : 'Log in'}</h1>
          {notice && !signingUp && <p className="notice" role="status">{notice}</p>}

          {signingUp && (
            <Field label="Name" name="name" autoComplete="name" required maxLength={80} error={errors.name} />
          )}
          <Field label="Email" name="email" type="email" autoComplete="username" required error={errors.email} />
          <Field
            key={signingUp ? 'new' : 'current'}
            label="Password"
            name="password"
            type="password"
            required
            minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            hint={signingUp ? 'At least 8 characters' : undefined}
            error={errors.password}
          />

          {errors.form && <p className="error" role="alert">{errors.form}</p>}
          <button className="button" disabled={busy}>{signingUp ? 'Create account' : 'Log in'}</button>
        </form>

        <p>
          {signingUp ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" className="link" onClick={switchMode}>
            {signingUp ? 'Log in' : 'Create an account'}
          </button>
        </p>

        {DEMO_EMAIL && (
          <div className="auth-demo">
            <p>Just looking? The demo account has three years of sample expenses.</p>
            <button
              type="button"
              className="button quiet"
              disabled={busy}
              onClick={() => attempt(() => api.login(DEMO_EMAIL, DEMO_PASSWORD))}
            >
              Open the demo account
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
