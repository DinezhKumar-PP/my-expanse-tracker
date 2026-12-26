// What the browser wakes up when a reminder arrives, also while the app is closed. The words are found here, because by the time it
// is shown "tomorrow" may be "today". Nothing else is done here: the app itself always comes from the server.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_MS = 24 * 60 * 60 * 1000

/** ₹1,24,000 or ₹1,240.50 */
function money(amount) {
  const digits = Number.isInteger(amount) ? 0 : 2
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(amount)
}

/** "House rent is due today", or "is due on 1 Jan", or "was due on 25 Dec" */
function dueText({ title, dueOn }) {
  const [year, month, day] = dueOn.split('-').map(Number)
  const now = new Date()
  const days = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS)
  const when = { 0: 'today', 1: 'tomorrow' }[days] ?? `on ${day} ${MONTHS[month - 1]}`
  return `${title} ${days < 0 ? 'was' : 'is'} due ${when}`
}

/** [title, text] for what the backend sends: { welcome, name, payments: [{ title, amount, dueOn }], count, total } */
function wordsFor({ welcome, name, payments, count, total }) {
  const lines = payments.map((payment) => `${dueText(payment)}, ${money(payment.amount)}`)
  if (welcome) {
    return ['Reminders are on', lines.length > 0 ? `Next: ${lines[0]}` : 'One comes three days before a payment is due, and again on the day.']
  }
  const where = name ? `${name}: ` : ''
  if (count === 1) return [where + dueText(payments[0]), money(payments[0].amount)]
  if (count > lines.length) lines.push(`and ${count - lines.length} more`)
  return [`${where}${count} payments, ${money(total)} in all`, lines.join('\n')]
}

self.addEventListener('push', (event) => {
  const message = event.data.json()
  const { welcome, profile, payments, count } = message
  const [title, body] = wordsFor(message)
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icon.png',
    badge: '/badge.png',
    tag: welcome ? 'welcome' : `profile ${profile ?? ''}`, // takes the place of the one before it
    renotify: true,
    // What to open. A payment of its own, if it is the only one.
    data: welcome ? null : { profile, month: payments[0].dueOn.slice(0, 7), payment: count === 1 ? payments[0].id : null },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openApp(event.notification.data))
})

/** Comes back to the app if it is open somewhere, or opens it. src/notifications.js takes it from there. */
async function openApp(reminder) {
  const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (page) {
    page.postMessage(reminder)
    return page.focus()
  }
  if (!reminder) return self.clients.openWindow('/')
  const { profile, month, payment } = reminder
  return self.clients.openWindow(`/?${new URLSearchParams({ profile: profile ?? '', month, payment: payment ?? '' })}#overview`)
}
