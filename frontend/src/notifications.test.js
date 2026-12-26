import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { deviceOf, reminderIn } from './notifications.js'

const TODAY = '2026-12-30T09:05:00'
const RENT = { id: 7, title: 'House rent', amount: 18500, dueOn: '2026-12-30' }
const BROADBAND = { id: 8, title: 'Broadband', amount: 799.5, dueOn: '2026-12-29' }
const GYM = { id: 9, title: 'Gym', amount: 1200, dueOn: '2026-12-31' }
const LOAN = { id: 10, title: 'Loan', amount: 124000, dueOn: '2027-01-02' }

/** Runs public/sw.js as a browser does. The pages are those of the app that are open. */
function phone(pages = []) {
  const heard = {}
  const shown = []
  const opened = []
  const self = {
    addEventListener: (type, listener) => { heard[type] = listener },
    registration: { showNotification: async (title, options) => { shown.push({ title, ...options }) } },
    clients: { matchAll: async () => pages, openWindow: async (address) => { opened.push(address) } },
  }
  class Now extends Date {
    constructor(...parts) {
      super(...(parts.length > 0 ? parts : [TODAY]))
    }
  }
  runInContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), createContext({ self, Date: Now, Intl, URLSearchParams }))

  const happen = async (type, event) => {
    let done
    heard[type]({ ...event, waitUntil: (promise) => { done = promise } })
    await done
  }
  return {
    opened,
    async receive(message) {
      await happen('push', { data: { json: () => message } })
      return { ...shown.at(-1), data: structuredClone(shown.at(-1).data) }
    },
    async press({ data }) {
      let isClosed = false
      await happen('notificationclick', { notification: { data, close: () => { isClosed = true } } })
      assert.ok(isClosed)
    },
  }
}

const about = (payments, more) => ({
  welcome: false, profile: null, name: '', payments, count: payments.length,
  total: payments.reduce((sum, { amount }) => sum + amount, 0), ...more,
})

test('one payment is the whole notification', async () => {
  const { title, body, tag, data } = await phone().receive(about([RENT]))
  assert.deepEqual([title, body], ['House rent is due today', '₹18,500'])
  assert.equal(tag, 'profile ')
  assert.deepEqual(data, { profile: null, month: '2026-12', payment: 7 })
})

test('the words fit the day it is shown on', async () => {
  const titleFor = async (payment) => (await phone().receive(about([payment]))).title
  assert.equal(await titleFor(GYM), 'Gym is due tomorrow')
  assert.equal(await titleFor(LOAN), 'Loan is due on 2 Jan')
  assert.equal(await titleFor(BROADBAND), 'Broadband was due on 29 Dec')
})

test('several payments get a line each', async () => {
  const { title, body, data } = await phone().receive(about([BROADBAND, RENT, GYM]))
  assert.equal(title, '3 payments, ₹20,499.50 in all')
  assert.equal(body, 'Broadband was due on 29 Dec, ₹799.50\nHouse rent is due today, ₹18,500\nGym is due tomorrow, ₹1,200')
  assert.deepEqual(data, { profile: null, month: '2026-12', payment: null })
})

test('those that do not fit are counted', async () => {
  const { title, body } = await phone().receive(about([RENT, GYM], { count: 9, total: 150000 }))
  assert.equal(title, '9 payments, ₹1,50,000 in all')
  assert.equal(body.split('\n').at(-1), 'and 7 more')
})

test('a joint profile has its name in front, and a notification of its own', async () => {
  const joint = { profile: 5, name: 'Home' }
  const one = await phone().receive(about([RENT], joint))
  assert.equal(one.title, 'Home: House rent is due today')
  assert.equal(one.tag, 'profile 5')
  assert.equal((await phone().receive(about([RENT, GYM], joint))).title, 'Home: 2 payments, ₹19,700 in all')
})

test('the first one says that they are on, and what comes next', async () => {
  const welcome = { welcome: true, profile: null, name: null, payments: [LOAN], count: 0, total: 0 }
  const { title, body, data } = await phone().receive(welcome)
  assert.deepEqual([title, body, data], ['Reminders are on', 'Next: Loan is due on 2 Jan, ₹1,24,000', null])
  assert.match((await phone().receive({ ...welcome, payments: [] })).body, /three days before/)
})

test('a press on one opens the app at the payment', async () => {
  for (const message of [about([RENT]), about([RENT], { profile: 5, name: 'Home' }), about([RENT, GYM])]) {
    const closed = phone()
    const notification = await closed.receive(message)
    await closed.press(notification)
    const { pathname, search } = new URL(closed.opened[0], 'https://app.example')
    assert.equal(pathname, '/')
    assert.deepEqual(reminderIn(search), notification.data)
  }
})

test('or tells the app, if it is open', async () => {
  const told = []
  const open = phone([{ postMessage: (data) => told.push(data), focus: async () => told.push('to the front') }])
  await open.press({ data: { profile: null, month: '2026-12', payment: 7 } })
  assert.deepEqual(told, [{ profile: null, month: '2026-12', payment: 7 }, 'to the front'])
  assert.deepEqual(open.opened, [])
})

test('the first one only opens the app', async () => {
  const closed = phone()
  await closed.press({ data: null })
  assert.deepEqual(closed.opened, ['/'])
})

test('other addresses are not about a reminder', () => {
  for (const search of ['', '?month=', '?month=2026-13', '?payment=7', '?month=soon&payment=7']) assert.equal(reminderIn(search), null)
  assert.deepEqual(reminderIn('?month=2026-12&payment=x&profile=y'), { profile: null, month: '2026-12', payment: null })
})

test('a phone, a tablet and a computer are told apart', () => {
  const on = (userAgent, maxTouchPoints = 0) => deviceOf({ userAgent, maxTouchPoints })
  assert.equal(on('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 5), 'phone')
  assert.equal(on('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 5), 'tablet')
  assert.equal(on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 5), 'phone')
  assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)', 5), 'tablet')
  assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'), 'computer')
  assert.equal(on('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 10), 'computer')
})
