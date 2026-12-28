import { motion } from 'motion/react'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SPRING } from '../ui/motion.js'
import { isNewer } from './versions.js'
import './android.css'

const UPDATE = 'intent://update#Intent;scheme=expense-tracker;package=app.expenses.tracker;end' // opens UpdateActivity.java
const NEEDS_NO_BROWSER = '1.0.3' // the first version with a window of its own. Before that, the browser had the login

/** Which version of the Android app this is, and the way to the next one. */
export default function AndroidApp({ app: { running, newest, isOld }, onClose }) {
  const hint = isNewer(NEEDS_NO_BROWSER, running)
    ? 'It needs no browser any more, and keeps your login by itself. So log in once more after the update.'
    : 'It takes a moment, and you stay logged in.'
  return (
    <div className="android-app">
      <div className="phone" aria-hidden="true">
        <motion.img
          src="/favicon.svg"
          alt=""
          initial={{ scale: 0, rotate: -120 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ ...BOUNCY, delay: 0.2 }}
        />
        <motion.span initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: 0.5 }} />
      </div>
      <p role="status">
        <strong>{isOld ? `Version ${newest.versionName} is here` : `Version ${running}`}</strong>
        <span className="hint">
          {isOld ? `You have ${running}. ${hint}` : 'This is the newest one.'}
        </span>
      </p>
      <div className="modal-actions">
        <button type="button" className="button" data-autofocus onClick={onClose}>{isOld ? 'Later' : 'Done'}</button>
        {isOld && (
          <motion.a className="button warm" href={UPDATE} whileTap={{ scale: 0.95 }} onClick={onClose}>
            <Icon name="download" />Update
          </motion.a>
        )}
      </div>
    </div>
  )
}
