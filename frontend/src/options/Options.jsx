import { useId, useState } from 'react'
import { Thumb } from '../ui/Pills.jsx'
import Investments from './Investments.jsx'
import Password from './Password.jsx'
import ReminderSwitch from './ReminderSwitch.jsx'
import './options.css'

const TABS = [{ id: 'password', name: 'Password' }, { id: 'investments', name: 'Investments' }, { id: 'reminders', name: 'Reminders' }]

/** The tabs in the options. All of them stay on the page, so what was typed in one is still there after a look at another. */
export default function Options({
  user, brokers, notifications, startOn, onPasswordChanged, onBroker, onApprove, onCancel, onSessionEnded,
}) {
  const [open, setOpen] = useState(startOn)
  const ids = useId()

  function turn(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    const next = TABS[(TABS.findIndex(({ id }) => id === open) + step + TABS.length) % TABS.length].id
    setOpen(next)
    document.getElementById(`${ids}-${next}-tab`).focus()
  }

  const panel = (id) => ({
    id: `${ids}-${id}`,
    role: 'tabpanel',
    'aria-labelledby': `${ids}-${id}-tab`,
    className: 'options-panel',
    inert: open !== id,
  })

  return (
    <div className="options">
      <div className="pills options-tabs" role="tablist" aria-label="Options">
        {TABS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${ids}-${id}-tab`}
            className="pill"
            aria-selected={open === id}
            aria-controls={`${ids}-${id}`}
            tabIndex={open === id ? 0 : -1}
            data-autofocus={open === id ? '' : undefined}
            onClick={() => setOpen(id)}
            onKeyDown={turn}
          >
            {open === id && <Thumb row={ids} />}
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="options-panels">
        <div {...panel('password')}>
          <Password
            user={user}
            device={notifications.name}
            onChanged={onPasswordChanged}
            onCancel={onCancel}
            onSessionEnded={onSessionEnded}
          />
        </div>
        <div {...panel('investments')}>
          <Investments
            brokers={brokers}
            onBroker={onBroker}
            onApprove={onApprove}
            onCancel={onCancel}
            onSessionEnded={onSessionEnded}
          />
        </div>
        <div {...panel('reminders')}>
          <ReminderSwitch notifications={notifications} onCancel={onCancel} />
        </div>
      </div>
    </div>
  )
}
