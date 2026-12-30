// What the people in a joint profile have invested, added up, and whose part of it is how large. Everyone counts with the money at
// their brokers once they have added it, and until then with what they put into savings and investments in the joint ledger.
// Never with both, because most of what goes to a broker is written down as well.

import { SAMPLES, totalOf } from './brokers.js'
import { investedLately, sumOf } from './insights.js'
import { colorOf, membersOf } from './profiles.js'

const LEDGER = { code: 'LEDGER', label: 'Ledger' } // the test tube for what is not at a broker

// For visitors of the demo, what the two in its joint profile put into the ledger is at the brokers, spread like this
const SPREAD = [[0.6, 0.25, 0.15], [0.35, 0.6, 0.05]]

function samplesOf(index, amount) {
  const spread = SPREAD[index % SPREAD.length]
  return SAMPLES.map((broker, place) => ({ ...broker, shares: amount * spread[place], cash: 0 }))
}

/** Those in the profile, and those who have left it but still have something in its ledger. */
const everyoneIn = (profile, ledger) => [...new Set([...membersOf(profile), ...ledger.map(({ by }) => by)])]

/**
 * How it is today. contributions: what the backend knows, as api.js describes it, mine: { username, brokers, areSamples }, the
 * brokers of whoever is looking, which are newer here than there, or null while they are unknown.
 * people: [{ name, color, isMe, hasAdded, read, putIn, total }] in the order of the profile, where read are the brokers that
 * count, and putIn is what counts from the ledger.
 * places: [{ code, label, amounts }], every broker and, if it is needed, the ledger. There is one amount for each of the people,
 * which is null if they have nothing to do with it.
 */
export function togetherOf(profile, { added, ledger }, { username, brokers, areSamples }, year) {
  const members = membersOf(profile)
  const people = everyoneIn(profile, ledger).map((name, index) => {
    const isMe = name === username
    const inLedger = sumOf(ledger.filter((line) => line.by === name && line.year <= year).map(({ invested }) => invested))
    const theirs = areSamples ? samplesOf(index, inLedger) : added.find((person) => person.username === name)?.brokers
    const read = !theirs ? [] : isMe && brokers && !areSamples ? brokers.filter(({ readAt }) => readAt) : theirs
    const putIn = read.length > 0 ? 0 : inLedger
    const total = sumOf([...read.map(totalOf), putIn])
    return { name, color: colorOf(profile, name), isMe, hasAdded: theirs !== undefined, read, putIn, total }
  }).filter(({ name, total }) => members.includes(name) || total !== 0)

  const all = brokers ?? [...new Map(people.flatMap(({ read }) => read).map((broker) => [broker.code, broker])).values()]
  const places = all.map(({ code, label }) => ({
    code,
    label,
    amounts: people.map(({ read }) => {
      const broker = read.find((item) => item.code === code)
      return broker ? totalOf(broker) : null
    }),
  }))
  if (people.some(({ putIn }) => putIn !== 0)) places.push({ ...LEDGER, amounts: people.map(({ putIn }) => putIn || null) })
  return { people, places, total: sumOf(people.map(({ total }) => total)) }
}

/**
 * What everyone put in according to the ledger, in a year and the two years before it, or in a month and the two before that.
 * people: [{ name, color, isMe, total }], with what it was in the last of the three. lately: the same as investedLately gives, with
 * one amount for each of the people.
 */
export function putInTogether(profile, data, period) {
  const { ledger } = data.contributions
  const isBy = (name) => ({ by }) => by === name
  const members = membersOf(profile)
  const each = everyoneIn(profile, ledger).map((name) => ({
    name,
    lately: investedLately({
      years: ledger.filter(isBy(name)),
      entries: data.entries.filter(isBy(name)),
      entriesBefore: data.entriesBefore.filter(isBy(name)),
    }, period).map(({ invested }) => invested),
  })).filter(({ name, lately }) => members.includes(name) || lately.some((amount) => amount !== 0))
  return {
    people: each.map(({ name, lately }) => ({ name, color: colorOf(profile, name), total: lately.at(-1) })),
    lately: investedLately(data, period).map((item, index) => ({ ...item, amounts: each.map(({ lately }) => lately[index]) })),
  }
}
