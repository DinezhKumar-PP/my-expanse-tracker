// What the investments came to at the end of a month or a year. That is the money at the brokers, as it was read for the last time
// by then, so every month keeps its amount. For the time before any of them was read, it is what had been put into savings and
// investments according to the ledger.

import { totalOf } from './brokers.js'
import { everyoneIn } from './contributions.js'
import { thisYear } from './format.js'
import { flowOf, sumOf } from './insights.js'
import { periodBefore } from './period.js'
import { colorOf, isJoint, membersOf } from './profiles.js'

/** The month that a period ends with, such as "2026-12". */
const lastMonthOf = ({ year, month }) => `${year}-${String(month ?? 12).padStart(2, '0')}`

/** Null if none had been read by the end of a period. A broker that nobody looked at for a while still has what was last known. */
function atBrokers(brokers, period) {
  const known = brokers.map(({ months }) => months.findLast(({ month }) => month <= lastMonthOf(period))).filter(Boolean)
  return known.length > 0 ? sumOf(known.map(totalOf)) : null
}

/** Everything that was put in until the end of a period, less what was taken out again. years: [{ year, invested }] */
function inLedger({ years, entries, entriesBefore }, { year, month }) {
  const whole = years.filter((item) => item.year < year || (item.year === year && !month)).map(({ invested }) => invested)
  const isUntilThen = ({ date }) => date.startsWith(`${year}-`) && date.slice(0, 7) <= lastMonthOf({ year, month })
  const part = month ? flowOf([...entriesBefore, ...entries].filter(isUntilThen)).invested : 0
  return sumOf([...whole, part])
}

/** What someone's own came to. Where they entered what it was at the end of a year, it goes on from there. */
function ownUntil(period, data, { brokers, areSamples }) {
  const { year, month = 12 } = period
  const known = data.pastTargets.filter(({ worth }) => worth !== null) // the latest first
  const entered = known.find((past) => past.year === year && month === 12)
  if (entered) return entered.worth
  if (areSamples) return sumOf([...brokers.map(totalOf), inLedger(data, period), -inLedger(data, { year: thisYear() })])
  const read = atBrokers(brokers, period)
  if (read !== null) return read
  const before = known.find((past) => past.year < year)
  const putIn = inLedger(data, period)
  return Math.max(0, before ? sumOf([before.worth, putIn, -inLedger(data, { year: before.year })]) : putIn)
}

/**
 * How it was at the end of a month and the two before it or, without a month, of a year and the two before it. What is still ahead
 * has what there is today. mine: { username, brokers, areSamples }, the brokers of whoever is looking.
 * lately: [{ year, month, amount, amounts }], the latest last. In a joint profile there are people: [{ name, color, amount }], with
 * what is theirs of the latest, and amounts has one for each of them, at any time.
 */
export function investedThen(profile, data, mine, { year, month }) {
  const last = { year, month: month ?? undefined }
  const periods = [periodBefore(periodBefore(last)), periodBefore(last), last]
  if (!isJoint(profile)) return { lately: periods.map((period) => ({ ...period, amount: ownUntil(period, data, mine) })) }

  const { added, ledger } = data.contributions
  const members = membersOf(profile)
  const people = everyoneIn(profile, ledger).map((name) => {
    const [years, entries, entriesBefore] = [ledger, data.entries, data.entriesBefore].map((list) => list.filter(({ by }) => by === name))
    // The samples that a visitor sees are nothing but what is in the ledger, spread over the brokers
    const theirs = mine.areSamples ? undefined : added.find(({ username }) => username === name)
    const brokers = name === mine.username && mine.brokers ? mine.brokers : theirs?.brokers
    const amounts = periods.map((period) => {
      const isIn = theirs && lastMonthOf(period) >= theirs.since // before that, it was nobody else's business
      return (isIn ? atBrokers(brokers, period) : null) ?? inLedger({ years, entries, entriesBefore }, period)
    })
    return { name, color: colorOf(profile, name), amounts }
  }).filter(({ name, amounts }) => members.includes(name) || amounts.some((amount) => amount !== 0))
  return {
    people: people.map(({ name, color, amounts }) => ({ name, color, amount: amounts.at(-1) })),
    lately: periods.map((period, index) => {
      const amounts = people.map((person) => person.amounts[index])
      return { ...period, amount: sumOf(amounts), amounts }
    }),
  }
}
