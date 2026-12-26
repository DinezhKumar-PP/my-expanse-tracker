import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import * as api from '../api.js'
import Field from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import { SOFT } from '../ui/motion.js'
import './profiles.css'

/**
 * Who is in a joint profile. Its owner invites people by their username and can take them out again. The others can leave, and
 * visitors of the demo account only look.
 */
export default function People({ profile, user, onChanged, onGone, onRename, onEnd, onClose, onSessionEnded }) {
  const [username, setUsername] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(null) // the username of the one who is about to be removed
  const isOwner = profile.owner === user.username && !user.lookOnly

  /** Every call answers with the profiles as they are afterwards. */
  async function send(call, onDone) {
    setErrors({})
    setBusy(true)
    try {
      onChanged(await call())
      onDone()
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      if (Object.keys(error.errors ?? {}).length > 0) setErrors(error.errors)
      else if (error.status === 404) onGone() // they left a moment ago
      else setErrors({ form: 'That didn’t work. Try again in a moment.' })
    }
    setBusy(false)
  }

  function invite(event) {
    event.preventDefault()
    send(() => api.invite(profile.id, username), () => setUsername(''))
  }

  const remove = (name) => send(() => api.removeMember(profile.id, name), () => setLeaving(null))

  return (
    <div className="entry-form">
      <ul className="people">
        <AnimatePresence initial={false}>
          {profile.members.map((member) => (
            <motion.li
              key={member.username}
              className="folding"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SOFT}
            >
              <div className={member.joined ? 'person' : 'person invited'}>
                <span className="person-mark" aria-hidden="true">{member.username.charAt(0).toUpperCase()}</span>
                <span className="person-name">{member.username}<small>{roleOf(member, profile, user)}</small></span>
                {isOwner && member.username !== user.username && (leaving === member.username ? (
                  <span className="person-actions">
                    <button type="button" className="button" disabled={busy} onClick={() => remove(member.username)}>Remove</button>
                    <button type="button" className="button" onClick={() => setLeaving(null)}>Keep</button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={member.joined ? `Remove ${member.username}` : `Take back the invitation of ${member.username}`}
                    onClick={() => setLeaving(member.username)}
                  >
                    <Icon name="close" />
                  </button>
                ))}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {isOwner && (
        <form className="invite" onSubmit={invite} noValidate>
          <Field
            label="Invite by username"
            name="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            data-autofocus={profile.members.length === 1 ? '' : undefined}
            hint="They get a request in the app. Until they accept it, they are awaited here and see nothing of this profile."
            error={errors.username}
          >
            <motion.button className="button warm" disabled={busy} whileTap={{ scale: 0.95 }}>Invite</motion.button>
          </Field>
        </form>
      )}

      {errors.form && <p className="error" role="alert">{errors.form}</p>}
      <div className="modal-actions">
        {!user.lookOnly && (
          <button type="button" className="button delete" onClick={onEnd}>
            <Icon name={isOwner ? 'trash' : 'logout'} /><span>{isOwner ? 'Delete' : 'Leave'}</span>
          </button>
        )}
        {isOwner && <button type="button" className="button" onClick={onRename}><Icon name="pencil" />Rename</button>}
        <button type="button" className="button" data-autofocus={profile.members.length > 1 ? '' : undefined} onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

function roleOf({ username, joined }, profile, user) {
  if (!joined) return 'Awaiting, has not accepted yet'
  const role = username === profile.owner ? 'Owner' : 'Can change everything'
  return username === user.username ? `You, ${role.charAt(0).toLowerCase()}${role.slice(1)}` : role
}
