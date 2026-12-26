import { useState } from 'react'
import * as api from '../api.js'
import { money } from '../format.js'
import SlideButton from '../ui/SlideButton.jsx'
import '../entry/entry.css'

export default function DeletePastYear({ profile, past: { year, amount, worth }, onDeleted, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(null) // says why

  async function remove() {
    setFailed(null)
    try {
      const answer = await api.removeTarget(profile.id, year)
      setTimeout(() => onDeleted(answer, { text: `Deleted ${year}`, icon: 'trash' }), 350) // leaves a moment to see that it worked
      return true
    } catch (error) {
      if (error.status === 401) onSessionEnded()
      else setFailed(error.errors?.form ?? 'Couldn’t delete this year. Try again in a moment.')
      return false
    }
  }

  return (
    <div className="delete-entry">
      <p><strong>{year}</strong>{money(Math.round(worth))} of {money(amount)}. This can’t be undone, but you can add the year again.</p>
      {failed && <p className="error" role="alert">{failed}</p>}
      <SlideButton label="Slide to delete" doneLabel="Deleted" onSlide={remove} />
      <button type="button" className="button wide" data-autofocus onClick={onCancel}>Keep it</button>
    </div>
  )
}
