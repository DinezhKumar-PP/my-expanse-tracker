import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import { SOFT } from '../ui/motion.js'
import './profiles.css'

/** The joint profiles that wait for an answer. They stand at the top of every view. */
export default function Invitations({ invitations, user, onJoined, onDeclined, onFailed, onSessionEnded }) {
  const [busy, setBusy] = useState(false)

  async function answer(call, onDone) {
    setBusy(true)
    try {
      onDone(await call())
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      onFailed(error.status === 404) // 404: it was taken back
    }
    setBusy(false)
  }

  return (
    <AnimatePresence>
      {invitations.map((invitation) => (
        <motion.section
          key={invitation.id}
          className="folding"
          aria-label={`Invitation from ${invitation.from}`}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={SOFT}
        >
          <div className="banner glass invitation">
            <p>
              <strong>{invitation.from}</strong> invites you to the joint profile <strong>{invitation.name}</strong>. If you accept,
              you both see and change what is in it. Your own ledger stays private.
            </p>
            <div className="invitation-actions">
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => answer(() => api.removeMember(invitation.id, user.username), onDeclined)}
              >
                Decline
              </button>
              <button
                type="button"
                className="button warm"
                disabled={busy}
                onClick={() => answer(() => api.joinProfile(invitation.id), (known) => onJoined(known, invitation))}
              >
                Accept
              </button>
            </div>
          </div>
        </motion.section>
      ))}
    </AnimatePresence>
  )
}
