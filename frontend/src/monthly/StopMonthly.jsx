import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { titleOf } from '../ledger.js'
import { nameOfMonth } from '../monthly.js'
import SlideButton from '../ui/SlideButton.jsx'
import '../entry/entry.css'

/** Ends a monthly expense before a month. */
export default function StopMonthly({ profile, item, month, labels, onDone, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(null) // says why
  const title = titleOf(item, labels)

  async function stop() {
    setFailed(null)
    try {
      await api.stopMonthly(profile.id, item.id, month)
    } catch (error) {
      if (error.status === 401) {
        onSessionEnded()
        return false
      }
      if (error.status !== 404) { // 404: someone else has stopped it already
        setFailed(error.errors?.form ?? 'Couldn’t stop it. Try again in a moment.')
        return false
      }
    }
    setTimeout(() => onDone({ text: `Stopped ${title}`, icon: 'trash' }), 350) // leaves a moment to see that it worked
    return true
  }

  return (
    <div className="delete-entry">
      <motion.img
        src={lookOf(item.category).icon}
        alt=""
        animate={{ rotate: [0, -7, 7, -5, 5, 0] }}
        transition={{ duration: 0.7, delay: 0.3 }}
      />
      <p>
        <strong>{title}</strong>
        No more reminders from {nameOfMonth(month)} on. What is paid stays in the ledger.
      </p>
      {failed && <p className="error" role="alert">{failed}</p>}
      <SlideButton label="Slide to stop" doneLabel="Stopped" onSlide={stop} />
      <button type="button" className="button wide" data-autofocus onClick={onCancel}>Keep it</button>
    </div>
  )
}
