import { motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { lookOf } from '../categories.js'
import { fullDate, money } from '../format.js'
import SlideButton from '../ui/SlideButton.jsx'
import './entry.css'

export default function DeleteEntry({ entry, onDeleted, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(null) // says why

  async function remove() {
    setFailed(null)
    try {
      await api.deleteEntry(entry)
    } catch (error) {
      if (error.status === 401) {
        onSessionEnded()
        return false
      }
      if (error.status !== 404) { // 404: it is already gone, which is what was asked for
        setFailed(error.errors?.form ?? `Couldn’t delete this ${entry.type}. Try again in a moment.`)
        return false
      }
    }
    setTimeout(() => onDeleted(entry), 350) // leaves a moment to see that it worked
    return true
  }

  return (
    <div className="delete-entry">
      <motion.img
        src={lookOf(entry.category).icon}
        alt=""
        animate={{ rotate: [0, -7, 7, -5, 5, 0] }}
        transition={{ duration: 0.7, delay: 0.3 }}
      />
      <p>
        <strong>{entry.description}</strong>
        {money(entry.amount)} on {fullDate(entry)}. This can’t be undone.
      </p>
      {failed && <p className="error" role="alert">{failed}</p>}
      <SlideButton label="Slide to delete" doneLabel="Deleted" tone="danger" onSlide={remove} />
      <button type="button" className="button wide" data-autofocus onClick={onCancel}>Keep it</button>
    </div>
  )
}
