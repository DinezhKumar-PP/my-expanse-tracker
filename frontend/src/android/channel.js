// In the Android app this page has a window of its own, without a browser around it (see the folder android). The two talk through
// an object that Page.java puts into the page.
//
// The page says "sky #0a1024", the color at the top of the screen, "on", "again" and "off" for reminders, where "again" never asks
// Android for its permission, and "settings", to open those of Android. The app says how reminders stand: "on", "off", "blocked",
// "refused" or "failed". And if somebody presses one while the app is open, it says what that leads to: "?profile=&month=2027-01&payment=7"

const app = globalThis.expenseTracker
const listeners = new Set()

export const isInApp = app !== undefined

export const tellApp = (words) => app?.postMessage(words)

/** Calls the listener with everything that the app says. Returns what ends that. */
export function listenToApp(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

if (isInApp) {
  app.onmessage = ({ data }) => {
    if (listeners.size > 0) listeners.forEach((listener) => listener(data))
    else if (data.startsWith('?')) location.assign(`/${data}#overview`) // nobody is logged in, so it waits in the address
  }
}
