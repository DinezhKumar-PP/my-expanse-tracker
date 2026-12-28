import { motion } from 'motion/react'
import { deviceOf } from '../notifications.js'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SPRING } from '../ui/motion.js'
import { sizeText } from './versions.js'
import './android.css'

const UPDATE = 'intent://update#Intent;scheme=expense-tracker;package=app.expenses.tracker;end' // opens UpdateActivity.java
const STEPS = [
  'Press Download, and open the file.',
  'Android asks once if your browser may install apps. Allow it.',
  'Press Install. From then on the app tells you when there is a new version.',
]

/** How to get the Android app. Inside of it: which version it is, and the way to the next one. */
export default function AndroidApp({ app: { running, newest, isOld }, onClose }) {
  const onComputer = deviceOf(navigator) === 'computer'
  const file = `/app/${newest?.file}`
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
      {running ? (
        <p role="status">
          <strong>{isOld ? `Version ${newest.versionName} is here` : `Version ${running}`}</strong>
          <span className="hint">
            {isOld ? `You have ${running}. It takes a moment, and you stay logged in.` : 'This is the newest one.'}
          </span>
          {isOld && (
            <span className="hint">
              Nothing happens? <a className="link" href={file} download={newest.file}>Download it</a> and open the file.
            </span>
          )}
        </p>
      ) : (
        <>
          <p>
            <strong>Your tracker on the home screen</strong>
            <span className="hint">It fills the whole screen, and has reminders of its own.</span>
          </p>
          {onComputer
            ? <p className="hint">Open this page on your Android phone, and choose Android app there too.</p>
            : <ol>{STEPS.map((step) => <li key={step}>{step}</li>)}</ol>}
          <p className="hint">Version {newest.versionName}, {sizeText(newest.size)}</p>
        </>
      )}
      <div className="modal-actions">
        <button type="button" className="button" data-autofocus onClick={onClose}>{isOld ? 'Later' : 'Done'}</button>
        {(isOld || !running) && (
          <motion.a
            className={`button ${onComputer ? '' : 'warm'}`}
            href={isOld ? UPDATE : file}
            download={isOld ? undefined : newest.file}
            whileTap={{ scale: 0.95 }}
            onClick={isOld ? onClose : undefined}
          >
            <Icon name="download" />{isOld ? 'Update' : 'Download'}
          </motion.a>
        )}
      </div>
    </div>
  )
}
