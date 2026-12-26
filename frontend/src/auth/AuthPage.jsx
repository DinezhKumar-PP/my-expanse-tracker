import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { useNewVersion } from '../newVersion.js'
import { moveSun } from '../scene/sky.js'
import Card from '../ui/Card.jsx'
import Field from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import { CARD, DECK, LINES, SOFT } from '../ui/motion.js'
import './auth.css'

// Only set by .env.development, so the demo button never reaches a production build.
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD

const FIRST_LIGHT = 0.3 // how high the sun gets once every field is filled in

// Things that float around the page: category, distance from the left and the top in percent, size in rem.
const FLOATING = [
  ['INCOME', 7, 62, 7.5], ['EATING_OUT', 27, 74, 5.2], ['HOUSING', 41, 15, 5.6], ['TRANSPORT', 19, 12, 4.4],
  ['TRAVEL', 88, 13, 6.4], ['SHOPPING', 91, 70, 5.4], ['EDUCATION', 46, 82, 4.6], ['ENTERTAINMENT', 58, 7, 4],
]

export default function AuthPage({ notice, onLogin }) {
  const [signingUp, setSigningUp] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const form = useRef(null)

  useEffect(() => moveSun(0), [])
  useNewVersion()

  async function attempt(action, refused = 'That login and password don’t match. Check both and try again.') {
    setErrors({})
    setBusy(true)
    try {
      onLogin(await action())
    } catch (error) {
      setBusy(false)
      if (error.status === 401) {
        setErrors({ form: refused })
      } else if (Object.keys(error.errors ?? {}).length > 0) {
        setErrors(error.errors)
      } else {
        setErrors({ form: 'The server isn’t responding. Try again in a moment.' })
      }
    }
  }

  function submit(event) {
    event.preventDefault()
    const { login, password, ...account } = Object.fromEntries(new FormData(event.currentTarget))
    attempt(async () => {
      if (signingUp) await api.register({ ...account, password })
      return api.login(signingUp ? account.email : login, password)
    })
  }

  /** The demo account is like any other: once its password has been changed, only the new one opens it. */
  async function openDemo() {
    form.current.elements[signingUp ? 'email' : 'login'].value = DEMO_EMAIL
    await attempt(() => api.login(DEMO_EMAIL, DEMO_PASSWORD), 'The demo account’s password was changed. Log in with the new one.')
  }

  /** The sky gets lighter with every field that is filled in. */
  function brighten(event) {
    const fields = [...event.currentTarget.querySelectorAll('input')]
    moveSun((fields.filter((field) => field.value).length / fields.length) * FIRST_LIGHT)
  }

  function switchMode() {
    setSigningUp(!signingUp)
    setErrors({})
  }

  return (
    <motion.div className="auth" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <div className="auth-floating" aria-hidden="true">
        {FLOATING.map(([category, left, top, size], index) => (
          <motion.span
            key={category}
            style={{ '--left': `${left}%`, '--top': `${top}%`, '--size': `${size}rem`, '--late': `${index * -1.3}s` }}
            variants={{ hidden: { opacity: 0, scale: 0, rotate: -50 }, shown: { opacity: 1, scale: 1, rotate: 0 }, gone: { opacity: 0, scale: 0, y: -120 } }}
            transition={{ type: 'spring', stiffness: 90, damping: 12, delay: 0.5 + index * 0.09 }}
          >
            <img src={lookOf(category).icon} alt="" />
          </motion.span>
        ))}
      </div>

      <motion.div className="auth-cover" variants={LINES}>
        <motion.p className="auth-title" variants={CARD}>Expense Tracker</motion.p>
        <motion.p className="auth-line" variants={CARD}>
          Your money, year by year. The more of it you keep, the higher the sun stands over the lake.
        </motion.p>
      </motion.div>

      <Card as="main" className="auth-card">
        {/* a new account is checked by the server, which knows what is wrong with each field */}
        <form ref={form} onSubmit={submit} onInput={brighten} noValidate={signingUp}>
          <h1>{signingUp ? 'Create your account' : 'Log in'}</h1>
          {notice && !signingUp && <p className="notice" role="status">{notice}</p>}

          <AnimatePresence initial={false}>
            {signingUp && (
              <motion.div
                key="new"
                className="folding auth-new"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SOFT}
              >
                <Field label="Name" name="name" autoComplete="name" required maxLength={80} error={errors.name} />
                <Field
                  label="Username"
                  name="username"
                  autoComplete="nickname"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={30}
                  hint="At least 3 letters or numbers, no spaces"
                  error={errors.username}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <Field
            label={signingUp ? 'Email' : 'Email or username'}
            name={signingUp ? 'email' : 'login'}
            type={signingUp ? 'email' : 'text'}
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            error={errors.email}
          />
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
          <motion.button className="button warm wide" disabled={busy} whileTap={{ scale: 0.97 }}>
            {signingUp ? 'Create account' : 'Log in'}<Icon name="arrow" />
          </motion.button>
        </form>

        <p className="auth-switch">
          {signingUp ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" className="link" onClick={switchMode}>
            {signingUp ? 'Log in' : 'Create an account'}
          </button>
        </p>

        {DEMO_EMAIL && (
          <div className="auth-demo">
            <p>Just looking? The demo account has a few years of sample entries.</p>
            <button
              type="button"
              className="button wide"
              disabled={busy}
              onClick={openDemo}
            >
              Open the demo account
            </button>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
