import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import AuthPage from '../auth/AuthPage.jsx'
import { DEMO_REFUSED, loginToDemo, NO_ANSWER } from '../auth/demo.js'
import { useNewVersion } from '../newVersion.js'
import Toast from '../ui/Toast.jsx'
import { isView, useHash } from '../views.js'
import Site from './Site.jsx'
import SiteHeader from './SiteHeader.jsx'
import './site.css'

/** Which form an address asks for: 'login' or 'register', or null for the website. What needs a login leads to it. */
function doorOf(hash) {
  if (hash === 'register') return hash
  return hash === 'login' || isView(hash) ? 'login' : null
}

/** What somebody sees who is not logged in: the website about the app, and the forms to get in. */
export default function Visitors({ notice, androidApp, onLogin }) {
  const door = doorOf(useHash())
  const place = useRef(0) // how far down somebody was on the website when they left it for a form
  const [opening, setOpening] = useState(false) // the demo account
  const [message, setMessage] = useState(null)
  useNewVersion()

  async function openDemo() {
    setOpening(true)
    try {
      onLogin(await loginToDemo())
    } catch (error) {
      setOpening(false)
      setMessage({ text: error.status === 401 ? DEMO_REFUSED : NO_ANSWER, icon: 'close' })
    }
  }

  function goToTop() {
    place.current = 0
    scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <motion.div exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <SiteHeader door={door} onHome={goToTop} />
      <AnimatePresence mode="wait">
        {door
          ? <AuthPage key="door" signingUp={door === 'register'} notice={notice} onLogin={onLogin} />
          : <Site key="site" place={place} opening={opening} androidApp={androidApp} onDemo={openDemo} />}
      </AnimatePresence>
      <Toast message={message} onGone={() => setMessage(null)} />
    </motion.div>
  )
}
