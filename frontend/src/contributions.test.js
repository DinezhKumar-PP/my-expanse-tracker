import assert from 'node:assert/strict'
import { test } from 'node:test'
import { putInTogether, togetherOf } from './contributions.js'
import { colorOf } from './profiles.js'

const member = (username, joined = true) => ({ username, joined })
const HOME = { id: 2, name: 'Home', owner: 'asha', members: [member('asha'), member('ravi'), member('mira', false)] }
const READ = '2026-12-30T09:00:00Z'
const at = (code, shares, cash, readAt = READ) => ({ code, label: code.toLowerCase(), shares, cash, readAt })
const none = (code) => at(code, null, null, null)
const LEDGER = [
  { by: 'asha', year: 2025, invested: 4000 },
  { by: 'ravi', year: 2025, invested: 1000 },
  { by: 'ravi', year: 2026, invested: 500.5 },
  { by: 'ravi', year: 2027, invested: 70 },
]
const lookedAtBy = (username, ...brokers) => ({ username, brokers })
const sums = ({ people }) => people.map(({ name, total }) => [name, total])
const amounts = ({ places }) => Object.fromEntries(places.map((place) => [place.code, place.amounts]))

test('nobody’s brokers count in a joint profile before they were added', () => {
  const mine = lookedAtBy('asha', at('GROWW', 0, 84776), none('DHAN'))
  const together = togetherOf(HOME, { added: [], ledger: [] }, mine, 2026)
  assert.deepEqual(sums(together), [['asha', 0], ['ravi', 0]])
  assert.deepEqual(together.people.map(({ isMe, hasAdded }) => [isMe, hasAdded]), [[true, false], [false, false]])
  assert.deepEqual(amounts(together), { GROWW: [null, null], DHAN: [null, null] })
})

test('everyone’s brokers add up once they were added, and one’s own are as new as on the page', () => {
  const added = [
    { username: 'ravi', brokers: [at('GROWW', 1000, 200.5)] },
    { username: 'asha', brokers: [at('GROWW', 0, 80000)] },
  ]
  const mine = lookedAtBy('asha', at('GROWW', 100, 84676), none('DHAN'))
  const together = togetherOf(HOME, { added, ledger: [] }, mine, 2026)
  assert.deepEqual(sums(together), [['asha', 84776], ['ravi', 1200.5]])
  assert.deepEqual(amounts(together), { GROWW: [84776, 1200.5], DHAN: [null, null] })
  assert.equal(together.total, 85976.5)

  const unknown = togetherOf(HOME, { added, ledger: [] }, { username: 'asha', brokers: null }, 2026)
  assert.deepEqual(amounts(unknown), { GROWW: [80000, 1200.5] }) // then it is what the backend knows
})

test('who has not added a broker counts with what they put in according to the ledger, and nobody with both', () => {
  const added = [{ username: 'asha', brokers: [at('GROWW', 0, 84776)] }]
  const together = togetherOf(HOME, { added, ledger: LEDGER }, lookedAtBy('ravi', none('GROWW')), 2026)
  assert.deepEqual(sums(together), [['asha', 84776], ['ravi', 1500.5]])
  assert.deepEqual(amounts(together), { GROWW: [84776, null], LEDGER: [null, 1500.5] })
  assert.equal(together.total, 86276.5)

  const withoutBrokers = [{ username: 'asha', brokers: [] }] // she has removed them all since
  assert.deepEqual(sums(togetherOf(HOME, { added: withoutBrokers, ledger: LEDGER }, lookedAtBy('asha', none('GROWW')), 2026)),
    [['asha', 4000], ['ravi', 1500.5]])
})

test('who has left keeps what they put into the ledger, and is not listed without it', () => {
  const ledger = [{ by: 'tara', year: 2025, invested: 300 }, { by: 'uma', year: 2027, invested: 5 }]
  const together = togetherOf(HOME, { added: [], ledger }, lookedAtBy('asha', none('GROWW')), 2026)
  assert.deepEqual(sums(together), [['asha', 0], ['ravi', 0], ['tara', 300]])
})

test('visitors see two people with sample amounts', () => {
  const mine = { ...lookedAtBy('asha', at('GROWW', 184250, 3420), at('INDMONEY', 900, 100), at('DHAN', 50, 0)), areSamples: true }
  const together = togetherOf(HOME, { added: [], ledger: LEDGER }, mine, 2026)
  assert.deepEqual([...sums(together), together.total], [['asha', 4000], ['ravi', 1500.5], 5500.5]) // as much as in the ledger
  assert.deepEqual(together.places.map(({ code }) => code), ['GROWW', 'INDMONEY', 'DHAN'])
  assert.ok(together.places.every((place) => place.amounts.length === 2 && place.amounts.every((amount) => amount > 0)))
})

test('people have different colours, the same ones for everybody', () => {
  const colors = ['asha', 'ravi', 'mira', 'tara'].map((name) => colorOf(HOME, name))
  assert.equal(new Set(colors).size, 4)
  assert.equal(colorOf(HOME, 'uma'), colorOf(HOME, 'tara')) // both are not in it
})

test('months and years that are over show what each person put in', () => {
  const entry = (by, date, amount, type = 'investment') => ({ by, date, amount, type })
  const data = {
    years: [{ year: 2025, invested: 5000 }, { year: 2026, invested: 500.5 }],
    contributions: { added: [], ledger: LEDGER },
    entriesBefore: [entry('asha', '2025-12-05', 4000), entry('ravi', '2025-12-06', 1000)],
    entries: [entry('ravi', '2026-01-02', 600.5), entry('ravi', '2026-02-02', 100, 'withdrawal'), entry('asha', '2026-02-02', 9, 'expense')],
  }
  const months = putInTogether(HOME, data, { year: 2026, month: 2 })
  assert.deepEqual(months.lately.map(({ month, invested, amounts }) => [month, invested, amounts]),
    [[12, 5000, [4000, 1000]], [1, 600.5, [0, 600.5]], [2, -100, [0, -100]]])
  assert.deepEqual(sums(months), [['asha', 0], ['ravi', -100]])

  const years = putInTogether(HOME, data, { year: 2026, month: null })
  assert.deepEqual(years.lately.map(({ year, invested, amounts }) => [year, invested, amounts]),
    [[2024, 0, [0, 0]], [2025, 5000, [4000, 1000]], [2026, 500.5, [0, 500.5]]])
})
