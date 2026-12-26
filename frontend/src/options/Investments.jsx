import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import * as api from '../api.js'
import { lookOf, totalOf } from '../brokers.js'
import { timeOrDay } from '../format.js'
import { throwCoins } from '../ui/coins.js'
import Field from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SOFT } from '../ui/motion.js'

/** Where the tokens and API keys go. What they give access to is on the overview, and not here. */
export default function Investments({ brokers, onBroker, onApprove, onCancel, onSessionEnded }) {
  return (
    <div className="options-form">
      <p className="hint">
        Paste what each broker gives you. This app only reads what you have there, and shows it on the overview.
        Tokens last about a day.
      </p>
      <ul className="brokers">
        {brokers.map((broker, index) => (
          <Broker
            key={broker.code}
            broker={broker}
            index={index}
            onBroker={onBroker}
            onApprove={onApprove}
            onSessionEnded={onSessionEnded}
          />
        ))}
      </ul>
      {brokers.length === 0 && <p className="error" role="alert">Couldn’t load your brokers. Reload the page to try again.</p>}
      <div className="modal-actions">
        <button type="button" className="button" onClick={onCancel}>Done</button>
      </div>
    </div>
  )
}

function Broker({ broker, index, onBroker, onApprove, onSessionEnded }) {
  const { code, label, connected, hasKey, readAt } = broker
  const { letters, color, page, path, wantsKey } = lookOf(broker)
  const [token, setToken] = useState('') // or an API key
  const [secret, setSecret] = useState('')
  const [errors, setErrors] = useState({}) // first: with the token or the key; last: with the secret, or anything else
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const tile = useRef(null)
  const name = useRef(null)

  async function change(call, sorry) {
    setErrors({})
    setBusy(true)
    try {
      const changed = await call()
      onBroker(changed)
      name.current.focus() // the button that was pressed is about to go
      return changed
    } catch (problem) {
      const { token: first, key = first, secret: last } = problem.errors ?? {}
      if (problem.status === 401) onSessionEnded()
      else setErrors({ first: key, last: last ?? (key ? undefined : sorry) })
    } finally {
      setBusy(false)
    }
  }

  async function connect(event) {
    event.preventDefault()
    const withKey = wantsKey && (secret || !token) // on its own it may be a token for one day
    const changed = await change(
      () => (withKey ? api.connectWithKey(code, token, secret) : api.connectBroker(code, token)),
      `Couldn’t connect ${label}. Try again in a moment.`,
    )
    if (!changed) return
    setToken('')
    setSecret('')
    const { left, top, width } = tile.current.getBoundingClientRect()
    if (totalOf(changed) > 0) throwCoins({ x: left + width / 2, y: top, count: 40 })
  }

  async function remove() {
    if (hasKey && !sure) setSure(true) // a token lasts a day anyway, but an API key would be missed
    else if (await change(() => api.removeBroker(code), `Couldn’t remove ${label}. Try again in a moment.`)) setSure(false)
  }

  const hint = readAt ? `The last token has expired. Last read: ${timeOrDay(readAt)}` : path
  const button = (
    <motion.button className={`button ${token ? 'warm' : ''}`} disabled={busy} whileTap={{ scale: 0.95 }}>
      {busy ? 'Checking…' : 'Connect'}
    </motion.button>
  )

  return (
    <motion.li
      className={`broker ${connected ? 'connected' : ''} ${busy ? 'busy' : ''}`}
      style={{ '--gel': color }}
      initial={{ opacity: 0, scale: 0.8, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...BOUNCY, delay: 0.12 + index * 0.06 }}
    >
      <span ref={tile} className="broker-tile" aria-hidden="true">
        {letters}
        <AnimatePresence initial={false}>
          {connected && (
            <motion.span
              className="broker-check"
              initial={{ scale: 0, rotate: -120 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={BOUNCY}
            >
              <Icon name="check" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <div className="broker-head">
        <p ref={name} className="broker-name" tabIndex={-1}>{label}</p>
        {!connected && page && (
          <a className="link away" href={page} target="_blank" rel="noreferrer" onClick={hasKey ? onApprove : undefined}>
            {hasKey ? 'Approve' : wantsKey ? 'Get an API key' : 'Get a token'}<Icon name="away" />
          </a>
        )}
        {(readAt || hasKey) && (
          <button
            type="button"
            className="link"
            disabled={busy}
            aria-label={hasKey && sure ? undefined : `Remove ${label}`}
            onClick={remove}
          >
            {hasKey && sure ? 'Remove the key?' : 'Remove'}
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {connected || hasKey ? (
          <Fold key="connected">
            <p className={errors.last ? 'error' : 'hint'} role="status">{errors.last ?? stateOf(broker)}</p>
          </Fold>
        ) : (
          <Fold key="token" as="form" onSubmit={connect} noValidate>
            {wantsKey ? (
              <div className="token pair">
                <Pasted
                  label={`${label} API key`}
                  placeholder="API key"
                  value={token}
                  onValue={setToken}
                  error={errors.first}
                />
                <Pasted
                  label={`${label} secret`}
                  placeholder="Secret"
                  value={secret}
                  onValue={setSecret}
                  error={errors.last}
                  hint={hint}
                >
                  {button}
                </Pasted>
              </div>
            ) : (
              <Pasted
                className="token"
                label={`${label} access token`}
                placeholder={readAt ? 'Paste a new token' : 'Paste your token'}
                value={token}
                onValue={setToken}
                error={errors.first ?? errors.last}
                hint={hint}
              >
                {button}
              </Pasted>
            )}
          </Fold>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

/** A field for something that nobody types by hand, or should see. */
function Pasted({ onValue, ...props }) {
  return (
    <Field
      onChange={(event) => onValue(event.target.value)}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      {...props}
    />
  )
}

/** How things stand with a broker that has a token or an API key. */
function stateOf({ label, connected, hasKey, silent, readAt }) {
  const lastRead = readAt && `Last read: ${timeOrDay(readAt)}`.replaceAll(' ', '\u00a0') // on one line
  if (silent) return `${label} isn’t answering. ${lastRead ?? 'Your key is saved, and the app keeps trying'}`
  if (!connected && readAt) return `${label} wants your approval once a day`
  if (!connected) return `Approve access at ${label}. If you have, the key or the secret is wrong`
  return `Connected${hasKey ? ' with an API key' : ''}. ${lastRead ?? ''}`
}

/** Opens and closes smoothly, and the window around it follows. */
function Fold({ as = 'div', children, ...props }) {
  const Sheet = motion[as]
  return (
    <Sheet
      className="folding"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={SOFT}
      {...props}
    >
      {children}
    </Sheet>
  )
}
