import { useEffect, useEffectEvent, useState } from 'react'
import { isIPhone } from '../notifications.js'
import { appIn, isNewer } from './versions.js'

const NEWEST = '/app/latest.json' // scripts/newest-app.mjs puts it there
const OFFERED = 'offered version of the app'
const FIRST_LOOK_ROUND = 1500 // in ms. Whoever has just opened the app wants to see something else first.

/** The version of the app that shows this page. Null in a browser. */
const running = (() => {
  const { pathname, search, hash } = location
  const { version, rest } = appIn(search)
  if (rest !== search) history.replaceState(history.state, '', pathname + rest + hash)
  try {
    if (version) sessionStorage.setItem('app', version) // the page can be loaded again without the app
    return sessionStorage.getItem('app')
  } catch {
    return version
  }
})()

/** Remembers that a version was offered. Whether it is the first time. */
function isNews(version) {
  try {
    if (localStorage.getItem(OFFERED) === version) return false
    localStorage.setItem(OFFERED, version)
    return true
  } catch {
    return false // it would come up every time
  }
}

/**
 * The Android app: the version that shows this page, and the newest one there is, both null if there is none. An older app offers
 * the newest one by itself, once. After that it is still in the menu.
 */
export function useAndroidApp() {
  const [newest, setNewest] = useState(null) // { versionName, file, size }
  const [isOpen, setIsOpen] = useState(false)
  const isOld = running !== null && newest !== null && isNewer(newest.versionName, running)

  const offer = useEffectEvent(() => {
    if (!isOld || document.querySelector('dialog[open], input:focus')) return
    if (isNews(newest.versionName)) setIsOpen(true)
  })

  useEffect(() => {
    async function look() {
      if (document.hidden) return
      try {
        const response = await fetch(NEWEST, { cache: 'no-store' })
        setNewest(await response.json())
      } catch {
        // none was built yet, or there is no connection
      }
    }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])

  useEffect(() => {
    if (!isOld) return
    const timer = setTimeout(offer, FIRST_LOOK_ROUND)
    return () => clearTimeout(timer)
  }, [isOld, newest])

  return {
    running,
    newest,
    isOld,
    isOffered: running !== null || (newest !== null && !isIPhone(navigator)),
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
  }
}
