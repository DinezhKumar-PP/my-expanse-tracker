import { useState } from 'react'
import * as api from '../api.js'
import SlideButton from '../ui/SlideButton.jsx'

/** Deletes a joint profile for everyone in it, which only its owner can do, or leaves it. */
export default function EndProfile({ profile, user, onEnded, onCancel, onSessionEnded }) {
  const [failed, setFailed] = useState(false)
  const isOwner = profile.owner === user.username

  async function end() {
    setFailed(false)
    try {
      await (isOwner ? api.deleteProfile(profile.id) : api.removeMember(profile.id, user.username))
    } catch (error) {
      if (error.status === 401) {
        onSessionEnded()
        return false
      }
      if (error.status !== 404) { // 404: it is already gone
        setFailed(true)
        return false
      }
    }
    setTimeout(onEnded, 350) // leaves a moment to see that it worked
    return true
  }

  return (
    <div className="delete-entry">
      <p>
        {isOwner
          ? 'Every entry and target in it is deleted, for everyone. This can’t be undone. What you keep in your own ledger is not touched.'
          : 'What you wrote down stays there for the others. To come back, you need a new invitation.'}
      </p>
      {failed && <p className="error" role="alert">That didn’t work. Try again in a moment.</p>}
      <SlideButton
        label={isOwner ? 'Slide to delete' : 'Slide to leave'}
        doneLabel={isOwner ? 'Deleted' : 'Done'}
        onSlide={end}
      />
      <button type="button" className="button wide" data-autofocus onClick={onCancel}>{isOwner ? 'Keep it' : 'Stay'}</button>
    </div>
  )
}
