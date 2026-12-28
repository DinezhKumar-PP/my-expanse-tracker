import { motion } from 'motion/react'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SPRING } from '../ui/motion.js'
import './android.css'

const UPDATE = 'intent://update#Intent;scheme=expense-tracker;package=app.expenses.tracker;end' // opens UpdateActivity.java

/** Which version of the Android app this is, and the way to the next one. */
export default function AndroidApp({ app: { running, newest, isOld }, onClose }) {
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
          {isOld ? `You have ${running}. It takes a moment, and you stay logged in.` : 'This is the newest one.'}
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
