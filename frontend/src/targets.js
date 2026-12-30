// How far the investments have come towards a target, what it takes to get there, and when that is likely to be. Gains and losses
// to come are left out, because nobody knows them. And what became of the targets of the years that are over.

import { dayOf, MONTHS, thisMonth, thisYear, today } from './format.js'
import { sumOf } from './insights.js'

const MONTHS_AHEAD = 50 * 12 // an estimate that lies further ahead than that says nothing
const A_BIT = 1e-6 // more than what gets lost in a division
const WELL_ABOVE = 1.1 // a tenth more than the target

export const USUALLY_AHEAD = 4 // years, for the target of a later year, until another one is chosen

export const now = () => ({ year: thisYear(), month: thisMonth(), day: dayOf({ date: today() }) })

/**
 * What the targets are measured by. worth: the money at the brokers or, as long as none was read, what was put in according
 * to the ledger. In a joint profile it is what everyone has together, which is known already. read: the brokers that were read.
 */
export function portfolioOf(data, brokers, { year }, together) {
  const read = together ? [] : brokers.filter(({ readAt }) => readAt)
  const alone = read.length > 0 ? sumOf(read.flatMap(({ shares, cash }) => [shares, cash])) : putIn(data.years, year)
  return {
    read,
    together,
    worth: together ? together.total : alone,
    pace: paceOf(data.pace),
  }
}

/**
 * What is invested and kept in an average month, and how much of it was invested in the current one already. What people in a joint
 * profile added of their own comes on top of what is in its ledger. The backend gives totals, so that no paisa gets lost here.
 * { invested: { usual, months }, kept: { usual, months }, soFar }, where months are the full ones that the longest of these averages
 * is from, or 0 if there was none yet, and it goes by the current month.
 */
export function paceOf({ ledger, added }) {
  const paces = [ledger, ...added.map(({ pace }) => pace)]
  const usually = (kind) => ({
    usual: paces.reduce((sum, { [kind]: { total, months } }) => sum + total / Math.max(1, months), 0),
    months: Math.max(...paces.map((pace) => pace[kind].months)),
  })
  return { invested: usually('invested'), kept: usually('kept'), soFar: sumOf(paces.map(({ soFar }) => soFar)) }
}

/** Everything that was put into savings and investments until now, less what was taken out again. */
export function putIn(years, thisYear) {
  return sumOf(years.filter(({ year }) => year <= thisYear).map(({ invested }) => invested))
}

/** How many months are left until a year is over, with the current one. */
const monthsUntil = (year, now) => (year - now.year) * 12 + 13 - now.month

/** What usually still comes until this month is over. soFar: what was invested in it already */
const stillThisMonth = (usual, soFar) => Math.max(0, usual - soFar)

/**
 * What the investments are likely to be worth at the end of a year, first with what is usually invested in a month, and then if all
 * that is usually kept was invested. [{ kind: 'invested' | 'kept', usual, expected }]
 */
export function waysUntil(year, worth, { invested, kept, soFar }, now) {
  const have = Math.max(0, worth)
  const wayWith = (kind, { usual }) => ({
    kind,
    usual,
    expected: usual > 0 ? sumOf([have, stillThisMonth(usual, soFar), usual * (monthsUntil(year, now) - 1)]) : have,
  })
  return [wayWith('invested', invested), wayWith('kept', kept)]
}

/**
 * How far investments with this worth are on the way to a target at the end of a year.
 * share: 0.84 for 84%, months: those that are left, with the current one, perMonth: what each of them needs,
 * expected: the worth at the end of that year if as much is invested as usual,
 * verdict: 'Behind' if that is not enough, 'On track' if it is, and 'Ahead' if it is well above or if the target is reached already,
 * ways: those of waysUntil, with { after, early } for when each of them reaches the target. after: how many months from now,
 * early: how many months that is before the end of the target's year, which is less than 0 if it is later. Both are null where a
 * way leads nowhere.
 */
export function progressOf({ year, amount }, worth, pace, now) {
  const have = Math.max(0, worth)
  const toGo = Math.max(0, sumOf([amount, -have]))
  const months = monthsUntil(year, now)
  const ways = waysUntil(year, worth, pace, now)
  const { expected } = ways[0]
  let verdict = expected < amount ? 'Behind' : 'On track'
  if (toGo === 0 || expected / amount > WELL_ABOVE - A_BIT) verdict = 'Ahead'
  const arrivalWith = ({ usual }) => {
    const after = usual > 0 ? Math.max(0, Math.ceil((toGo - stillThisMonth(usual, pace.soFar)) / usual - A_BIT)) : Infinity
    return after > MONTHS_AHEAD ? { after: null, early: null } : { after, early: months - 1 - after }
  }
  return {
    share: have / amount,
    toGo,
    months,
    perMonth: toGo / months,
    expected,
    verdict,
    ways: ways.map((way) => ({ ...way, ...arrivalWith(way) })),
  }
}

/** The month that comes so many months after another one. */
export function monthAfter({ year, month }, count) {
  const index = month - 1 + count
  return { year: year + Math.floor(index / 12), month: (index % 12) + 1 }
}

/**
 * The targets of the years that are over, the latest first, with the worth of the investments at the end of each. Where nobody
 * entered that, and nothing was known from a broker, it is what was put in until then according to the ledger.
 */
export function pastTargetsOf({ pastTargets, years }) {
  return pastTargets.filter(({ amount }) => amount !== null).map(({ year, amount, worth }) => {
    const reached = worth ?? Math.max(0, putIn(years, year))
    return { year, amount, worth: reached, isFromLedger: worth === null, ...outcomeOf(amount, reached) }
  })
}

/** share: 0.84 for 84%, verdict: 'Reached' or 'Missed' */
export const outcomeOf = (amount, worth) => ({ share: worth / amount, verdict: worth >= amount ? 'Reached' : 'Missed' })

/** What the investments were worth at the end of a year that has no target, as far as that is known, or null. */
export function worthIn(year, { pastTargets, years }) {
  return pastTargets.find((past) => past.year === year)?.worth ?? (Math.max(0, putIn(years, year)) || null)
}

/** Whole percent, but 100 only once a target is reached. */
export const percentOf = (share) => Math.floor(share * 100 + A_BIT)
export const percentInWords = (percent) => (percent > 999 ? '>999%' : `${percent}%`)

/**
 * The audit history, told target by target: this year's, then the later one, then those of the years that are over, and then
 * those that were removed. lines: the latest change first and what the target was at the beginning last, year: the one it is
 * for since then
 */
export function storiesOf(history, now) {
  const stories = []
  for (const line of history.toReversed()) {
    let story = stories.find(({ year, isRemoved }) => year === line.oldYear && !isRemoved)
    if (!story) stories.push(story = { id: line.id, lines: [] })
    story.lines.unshift(line)
    story.year = line.newYear ?? line.oldYear
    story.isRemoved = line.status === 'REMOVED'
    story.counts = !story.isRemoved && story.year >= now.year
  }
  return [
    ...stories.filter(({ counts }) => counts).sort((a, b) => a.year - b.year),
    ...stories.filter(({ counts, isRemoved }) => !counts && !isRemoved).sort((a, b) => b.year - a.year),
    ...stories.filter(({ isRemoved }) => isRemoved).sort((a, b) => b.lines[0].id - a.lines[0].id),
  ]
}

/** "5 days", "8 months" or "4 years 2 months": what is left of the time until a year is over. */
export function timeLeft(year, now, daysLeft) {
  if (year === now.year && daysLeft < 60) return daysLeft === 0 ? 'Ends today' : counted(daysLeft, 'day')
  return yearsAndMonths((year - now.year) * 12 + 12 - now.month + (now.day <= 15 ? 1 : 0))
}

/** "just in time", "2 years 6 months early" or "4 months late", from what progressOf calls early. */
export function earlyInWords(months) {
  return months === 0 ? 'just in time' : `${yearsAndMonths(Math.abs(months))} ${months > 0 ? 'early' : 'late'}`
}

const yearsAndMonths = (months) =>
  [counted(Math.floor(months / 12), 'year'), counted(months % 12, 'month')].filter(Boolean).join(' ')
const counted = (number, unit) => number > 0 && `${number} ${unit}${number === 1 ? '' : 's'}`

/** "this month", "in August" or "in August 2029" */
export function arrivalInWords({ year, month }, now) {
  if (year === now.year) return month === now.month ? 'this month' : `in ${MONTHS[month - 1]}`
  return `in ${MONTHS[month - 1]} ${year}`
}
