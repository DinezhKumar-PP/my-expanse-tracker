import { useEffect, useState } from 'react'
import * as api from './api.js'
import AuthPage from './AuthPage.jsx'
import Dashboard from './Dashboard.jsx'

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

  function showLogin(message) {
    setNotice(message)
    setUser(null)
  }

  if (user === undefined) {
    return <p className="startup" role="status">{waiting && 'Waiting for the server to start…'}</p>
  }
  if (user === null) {
    return <AuthPage notice={notice} onLogin={setUser} />
  }
  return (
    <Dashboard
      user={user}
      onLoggedOut={() => showLogin('')}
      onSessionEnded={() => showLogin('Your login has expired. Log in again to continue.')}
    />
  )
}
