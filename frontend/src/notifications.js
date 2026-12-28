// Reminders that reach this device as notifications, also while the app is closed. The browser signs up at the push service of its
// maker, the backend sends them there, and public/sw.js puts them on the screen. The Android app has no push service. It asks the
// backend by itself (see Reminders.java), and this page only tells it whether to do so.

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { isInApp, listenToApp, tellApp } from './android/channel.js'
import * as api from './api.js'

const PATIENCE = 60_000 // in ms. A browser that signs up for the first time may need half of it.
const BREAK = 1000 // in ms. Edge never answers if it has to sign up again right after signing off.

const isPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** iPads say that they are Macs, but those have no touchscreen. */
const isTouchMac = ({ userAgent, maxTouchPoints }) => /Macintosh/.test(userAgent) && maxTouchPoints > 1
const isIPhone = (browser) => /iPhone|iPad/.test(browser.userAgent) || isTouchMac(browser)

/** What the app is open on: 'phone', 'tablet' or 'computer'. */
export function deviceOf(browser) {
  if (/iPhone|Android.*Mobile/.test(browser.userAgent)) return 'phone'
  return /iPad|Android/.test(browser.userAgent) || isTouchMac(browser) ? 'tablet' : 'computer'
}

/** What a notification was about, from the address it opens: { profile, month, payment }. Null in any other address. */
export function reminderIn(search) {
  const parts = new URLSearchParams(search)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(parts.get('month'))) return null
  return { profile: Number(parts.get('profile')) || null, month: parts.get('month'), payment: Number(parts.get('payment')) || null }
}

const keyOf = (username) => `reminders of ${username}`

/** Whether someone turned them on here. So they are back after the next login, or once the browser allows them again. */
function areWanted(username) {
  try {
    return localStorage.getItem(keyOf(username)) !== null
  } catch {
    return false // this browser remembers nothing
  }
}

function remember(username, areOn) {
  try {
    if (areOn) localStorage.setItem(keyOf(username), 'on')
    else localStorage.removeItem(keyOf(username))
  } catch {
    // then they have to be turned on again after the next login
  }
}

/** How things stand, or null if this browser has yet to sign up again because they were turned on here before. */
function stateFor({ username, lookOnly }) {
  if (lookOnly) return 'off'
  if (!isPossible()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && areWanted(username) ? null : 'off'
}

/** Makes sure that the backend can reach this browser, which must be allowed to show notifications. Returns its name there. */
async function signUp() {
  const [{ key, devices }] = await Promise.all([api.reminders(), navigator.serviceWorker.register('/sw.js')])
  const { pushManager } = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: key }
  const subscription = await pushManager.subscribe(options).catch(async (error) => {
    const old = await pushManager.getSubscription()
    if (!old) throw error
    await old.unsubscribe() // it is for another key, which the backend had before
    await new Promise((done) => setTimeout(done, BREAK))
    return pushManager.subscribe(options)
  })
  const name = subscription.toJSON().keys.p256dh
  if (devices.includes(name)) return name
  try {
    await api.turnOnReminders(subscription)
  } catch (error) {
    if (error.status === 400) await subscription.unsubscribe() // nothing gets through, so the next try begins with a new one
    throw error
  }
  return name
}

/** Fails if the browser does not answer. If it does so later on, onDone still hears of it. */
const signUpInTime = (onDone) => Promise.race([
  signUp().then(onDone),
  new Promise((_, fail) => setTimeout(fail, PATIENCE, new Error('No answer'))),
])

/** Whoever opens the app sees there what is to be paid. */
async function clearScreen() {
  const registration = await navigator.serviceWorker?.getRegistration()
  const shown = await registration?.getNotifications?.() ?? []
  shown.forEach((notification) => notification.close())
}

/** A reminder that was pressed is open now, and does not come back when the page is loaded again. */
function cleanAddress() {
  if (reminderIn(location.search)) history.replaceState(history.state, '', location.pathname + location.hash)
}

/** Whatever is still sent to this device is not shown any more. */
export async function signOff() {
  if (isInApp) return tellApp('off')
  try {
    await clearScreen()
    const registration = await navigator.serviceWorker?.getRegistration()
    const subscription = await registration?.pushManager?.getSubscription()
    await subscription?.unsubscribe()
  } catch {
    // then it can't have signed up
  }
}

const NOT_NOW = 'That didn’t work. Try again in a moment.'

function problemOf(error) {
  if (error.errors?.form) return error.errors.form
  if (error instanceof DOMException) return 'This browser can’t receive notifications. Try Chrome, Edge or Firefox.'
  return NOT_NOW
}

function useBrowserNotifications(user, onOpen, onSessionEnded) {
  const [{ state, name }, setStatus] = useState(() => ({ state: stateFor(user) })) // the name only while they are on
  const { username } = user

  useEffect(() => {
    if (state !== null) return
    signUpInTime((name) => setStatus({ state: 'on', name })).catch(() => setStatus({ state: 'off' }))
  }, [state])

  const open = useEffectEvent(({ data }) => { if (data) onOpen(data) })
  const lookAgain = useEffectEvent(() => setStatus({ state: stateFor(user) }))
  const clearOut = useEffectEvent(() => { if (state === 'off') signOff() })

  useEffect(() => {
    let permission
    clearScreen()
    clearOut() // they may still come for someone else, whose login has run out
    navigator.permissions?.query({ name: 'notifications' }).then((status) => {
      permission = status
      status.onchange = lookAgain // somebody changed it in the settings of the browser
    }).catch(() => {}) // this browser can't tell
    const comeBack = () => { if (!document.hidden) clearScreen() }
    navigator.serviceWorker?.addEventListener('message', open)
    document.addEventListener('visibilitychange', comeBack)
    cleanAddress()
    return () => {
      if (permission) permission.onchange = null
      navigator.serviceWorker?.removeEventListener('message', open)
      document.removeEventListener('visibilitychange', comeBack)
    }
  }, [])

  /** Null if that worked, and what went wrong if it did not. */
  async function turnOn() {
    const answer = await Notification.requestPermission() // comes first, because browsers only ask right after a click
    if (answer === 'denied') return setStatus({ state: 'blocked' })
    if (answer !== 'granted') return 'Press Allow when the browser asks you, or nothing can be shown.'
    try {
      await signUpInTime((name) => {
        remember(username, true)
        setStatus({ state: 'on', name })
      })
      return null
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      return problemOf(error)
    }
  }

  async function turnOff() {
    try {
      await api.turnOffReminders(name)
    } catch (error) {
      if (error.status === 401) return onSessionEnded()
      return problemOf(error)
    }
    remember(username, false)
    setStatus({ state: 'off' }) // the browser stays signed up until the app is opened again, in case they are turned on again at once
    return null
  }

  return {
    state,
    name,
    device: deviceOf(navigator),
    needsHomeScreen: isIPhone(navigator),
    turnOn,
    turnOff,
  }
}

function useAppNotifications({ username, lookOnly }, onOpen) {
  const [state, setState] = useState(null)
  const waiting = useRef(null) // gets the app's answer

  const hear = useEffectEvent((words) => {
    const pressed = reminderIn(words)
    if (pressed) return onOpen(pressed)
    setState(words === 'on' || words === 'blocked' ? words : 'off')
    waiting.current?.(words)
  })

  useEffect(() => {
    const stop = listenToApp(hear)
    // If this person didn't want any here, they may still be on for someone else, whose login has run out
    tellApp(!lookOnly && areWanted(username) ? 'again' : 'off')
    cleanAddress()
    return stop
  }, [username, lookOnly])

  const ask = (words) => new Promise((done) => {
    waiting.current = done
    tellApp(words)
  })

  async function turnOn() {
    const answer = await ask('on')
    if (answer === 'on') remember(username, true)
    if (answer === 'refused') return 'Press Allow when Android asks you, or nothing can be shown.'
    return answer === 'failed' ? NOT_NOW : null
  }

  async function turnOff() {
    await ask('off')
    remember(username, false)
    return null
  }

  return {
    state: lookOnly ? 'off' : state,
    device: deviceOf(navigator),
    turnOn,
    turnOff,
    openSettings: () => tellApp('settings'),
  }
}

/**
 * Whether this device shows the reminders of whoever is logged in. The state is 'on' or 'off', 'blocked' if the browser or Android
 * was told to show no notifications from here, 'unsupported' if there are none, or null for a moment until that is known. onOpen
 * gets what was pressed while the app is open. turnOn and turnOff return what went wrong, or null.
 */
export const useNotifications = isInApp ? useAppNotifications : useBrowserNotifications
