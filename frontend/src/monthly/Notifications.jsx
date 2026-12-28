import { motion } from 'motion/react'
import { useState } from 'react'
import Icon from '../ui/Icon.jsx'
import { BOUNCY } from '../ui/motion.js'
import PaymentRow from './PaymentRow.jsx'
import './monthly.css'

const STATES = {
  on: 'Reminders are on',
  off: 'Reminders are off',
  unsupported: 'This browser can’t show notifications',
}
const EXAMPLES = [
  ['3 days before', 'House rent is due on 5 Jan'],
  ['On the day', 'House rent is due today'],
  ['The day after', 'House rent was due on 5 Jan'],
]

/**
 * What the bell in the header opens: the payments that have to be made about now, and the switch that also brings them to the
 * screen of the device that shows this. As long as there are none, examples stand in their place.
 */
export default function Notifications({ payments, labels, withNames, notifications, lookOnly, onOpen, onClose }) {
  const { state, device, needsHomeScreen, turnOn, turnOff, openSettings } = notifications // the last one only in the Android app
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(false)
  const isOn = state === 'on'

  async function change() {
    setProblem(null)
    setBusy(true)
    setProblem(await (isOn ? turnOff() : turnOn()) ?? null)
    setBusy(false)
  }

  return (
    <div className="notifications" data-state={state}>
      {payments.length > 0 && (
        <ul className="payments">
          {payments.map((payment) => (
            <li key={`${payment.item.id} ${payment.month}`}>
              <PaymentRow payment={payment} labels={labels} withNames={withNames} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
      <div className="this-device">
        <span className="bell-tile" aria-hidden="true"><Icon name="bell" /></span>
        <p role="status">
          <strong>This {device}</strong>
          <span className="hint">
            {state === 'blocked' ? `${openSettings ? 'Android' : 'Your browser'} blocks notifications from this app` : STATES[state] ?? 'One moment…'}
          </span>
        </p>
      </div>
      {state === 'blocked' && (
        <p className="hint">
          {openSettings
            ? 'Open the settings, allow the notifications of this app there, and come back.'
            : 'To allow them, press the icon to the left of the address, then Permissions, then Notifications. On a phone, its own settings have to allow notifications from the browser as well.'}
        </p>
      )}
      {state === 'unsupported' && (
        <p className="hint">
          {needsHomeScreen
            ? 'On an iPhone or iPad they only work from the Home Screen. Press Share, then Add to Home Screen. Open the app from there, and come back here.'
            : 'Open this page in Chrome, Edge or Firefox to get them.'}
        </p>
      )}
      {payments.length === 0 && (
        <ul className="examples" aria-label="When a notification comes">
          {EXAMPLES.map(([when, text], index) => (
            <motion.li
              key={when}
              className="example"
              animate={isOn ? { scale: [1, 1.05, 1] } : { scale: 1 }}
              initial={false}
              transition={isOn ? { duration: 0.45, delay: 0.2 + index * 0.12 } : BOUNCY}
            >
              <img src="/favicon.svg" alt="" />
              <small>{when}</small>
              <span>{text}</span>
            </motion.li>
          ))}
        </ul>
      )}
      <p className="hint">
        {payments.length === 0
          ? 'They come after 9 in the morning. Once a payment is marked as paid, nothing more comes about it.'
          : 'One comes three days before a payment is due, on the day, and the day after if it is still not paid. Always after 9 in the morning.'}
      </p>
      {lookOnly && <p className="hint">This demo is only to look at. Create an account to get them on your phone.</p>}
      {problem && state === 'off' && <p className="error" role="alert">{problem}</p>}
      <div className="modal-actions">
        <button type="button" className="button" data-autofocus onClick={onClose}>Done</button>
        {!lookOnly && (isOn || state === 'off') && (
          <motion.button
            type="button"
            className={`button ${isOn ? '' : 'warm'}`}
            disabled={busy}
            whileTap={{ scale: 0.95 }}
            onClick={change}
          >
            <Icon name="bell" />{busy ? 'One moment…' : isOn ? 'Turn off' : 'Turn on'}
          </motion.button>
        )}
        {state === 'blocked' && openSettings && (
          <motion.button type="button" className="button warm" whileTap={{ scale: 0.95 }} onClick={openSettings}>
            <Icon name="bell" />Open settings
          </motion.button>
        )}
      </div>
    </div>
  )
}
