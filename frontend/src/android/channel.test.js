import assert from 'node:assert/strict'
import test from 'node:test'

const REMINDER = '?profile=&month=2027-01&payment=7'

/** The channel as it is with or without the app. Every number is a new one, because a module only runs once. */
async function channel(number, app) {
  globalThis.expenseTracker = app
  const opened = []
  globalThis.location = { assign: (address) => opened.push(address) }
  return { ...await import(`./channel.js?${number}`), opened }
}

test('in a browser there is nobody to talk to', async () => {
  const { isInApp, tellApp, listenToApp } = await channel(1, undefined)
  assert.equal(isInApp, false)
  tellApp('on')
  listenToApp(() => {})()
})

test('the page and the app hear each other', async () => {
  const said = []
  const app = { postMessage: (words) => said.push(words) }
  const { isInApp, tellApp, listenToApp } = await channel(2, app)
  assert.equal(isInApp, true)
  tellApp('sky #0a1024')
  assert.deepEqual(said, ['sky #0a1024'])

  const heard = []
  const stop = listenToApp((words) => heard.push(words))
  app.onmessage({ data: 'on' })
  stop()
  app.onmessage({ data: 'off' })
  assert.deepEqual(heard, ['on'])
})

test('a reminder that is pressed while nobody is logged in waits in the address', async () => {
  const app = {}
  const { listenToApp, opened } = await channel(3, app)
  app.onmessage({ data: 'off' })
  app.onmessage({ data: REMINDER })
  assert.deepEqual(opened, [`/${REMINDER}#overview`])

  listenToApp(() => {})
  app.onmessage({ data: REMINDER })
  assert.equal(opened.length, 1)
})
