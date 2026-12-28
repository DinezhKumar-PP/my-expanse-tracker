import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useEffect, useState } from 'react'
import AndroidApp from './android/AndroidApp.jsx'
import { useAndroidApp } from './android/useAndroidApp.js'
import * as api from './api.js'
import Dashboard from './Dashboard.jsx'
import ring from './overview/ring.glsl?raw'
import tumbler from './overview/tumbler.glsl?raw'
import vial from './overview/vial.glsl?raw'
import Scene from './scene/Scene.jsx'
import Visitors from './site/Visitors.jsx'
import wheel from './spending/wheel.glsl?raw'
import Modal from './ui/Modal.jsx'
import Safety from './ui/Safety.jsx'
import { prepare } from './ui/workshop.js'
import { isView } from './views.js'

const RETRY_MS = 2000

/** Changes what is behind the # without a step to go back to. */
const goTo = (hash) => history.replaceState(history.state, '', location.pathname + location.search + hash)

export default function App() {
  const [user, setUser] = useState(undefined) // undefined: not known yet, null: logged out
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState('')
  const androidApp = useAndroidApp()

  // Ask who is logged in. Keep asking while the backend is still starting up.
  useEffect(() => {
    let cancelled = false
    let timer
    async function check() {
      try {
        const profile = await api.me() // null for a visitor
        if (!cancelled) setUser(profile)
      } catch {
        if (cancelled) return
        setWaiting(true)
        timer = setTimeout(check, RETRY_MS)
      }
    }
    check()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [])

  // The glass objects are ready by the time they are needed.
  useEffect(() => { [ring, tumbler, vial, wheel].forEach(prepare) }, [])

  const isInApp = () => isView(location.hash.slice(1))

  function enter(profile) {
    if (!isInApp()) goTo('') // #login or #register. The search stays, because it can say what a notification was about
    setUser(profile)
  }

  function leave() {
    goTo('')
    scrollTo(0, 0)
    setNotice('')
    setUser(null)
  }

  /** Asks for the password again. The address stays, so that it goes on in the same view. */
  function endSession() {
    if (!isInApp()) goTo('#overview')
    setNotice('Your login has expired. Log in again to continue.')
    setUser(null)
  }

  return (
    <MotionConfig reducedMotion="user">
      <Scene />
      <Safety>
        <AnimatePresence mode="wait">
          {user === undefined ? (
            <motion.p key="start" className="startup" role="status" exit={{ opacity: 0 }}>
              {waiting && 'Waiting for the server to start…'}
            </motion.p>
          ) : user === null ? (
            <Visitors key="visitors" notice={notice} androidApp={androidApp} onLogin={enter} />
          ) : (
            <Dashboard key="ledger" user={user} androidApp={androidApp} onLoggedOut={leave} onSessionEnded={endSession} />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {androidApp.isOpen && (
            <Modal title="Android app" onClose={androidApp.close}>
              <AndroidApp app={androidApp} onClose={androidApp.close} />
            </Modal>
          )}
        </AnimatePresence>
      </Safety>
    </MotionConfig>
  )
}
