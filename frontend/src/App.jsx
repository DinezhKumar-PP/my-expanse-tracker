import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useEffect, useState } from 'react'
import * as api from './api.js'
import AuthPage from './auth/AuthPage.jsx'
import Dashboard from './Dashboard.jsx'
import ring from './overview/ring.glsl?raw'
import tumbler from './overview/tumbler.glsl?raw'
import vial from './overview/vial.glsl?raw'
import Scene from './scene/Scene.jsx'
import wheel from './spending/wheel.glsl?raw'
import Safety from './ui/Safety.jsx'
import { prepare } from './ui/workshop.js'

const RETRY_MS = 2000

export default function App() {
  const [user, setUser] = useState(undefined) // undefined: not known yet, null: logged out
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState('')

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

  // The glass objects are ready by the time someone has logged in.
  useEffect(() => { [ring, tumbler, vial, wheel].forEach(prepare) }, [])

  function showLogin(message) {
    setNotice(message)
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
            <AuthPage key="login" notice={notice} onLogin={setUser} />
          ) : (
            <Dashboard
              key="ledger"
              user={user}
              onLoggedOut={() => showLogin('')}
              onSessionEnded={() => showLogin('Your login has expired. Log in again to continue.')}
            />
          )}
        </AnimatePresence>
      </Safety>
    </MotionConfig>
  )
}
