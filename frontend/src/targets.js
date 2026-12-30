// How far the investments have come towards a target, and what it takes to get there. Gains and losses to come are left
// out, because nobody knows them. And what became of the targets of the years that are over.

import { dayOf, MONTHS, thisMonth, thisYear, today } from './format.js'
import { monthFlows, sumOf } from './insights.js'

const MONTHS_BACK = 12 // a whole year, so that a bonus or a yearly deposit counts, too
const A_BIT = 1e-6 // more than what gets lost in a division
const WELL_ABOVE = 1.1 // a tenth more than the target

export const now = () => ({ year: thisYear(), month: thisMonth(), day: dayOf({ date: today() }) })

/**
 * What the targets are measured by. worth: the money at the brokers or, as long as none was read, what was put in according
 * to the ledger. In a joint profile it is what everyone has together, which is known already. read: the brokers that were read.
 * pace: not known until the entries of this year are there.
 */
export function portfolioOf(data, brokers, { year, month }, together) {
  const read = together ? [] : brokers.filter(({ readAt }) => readAt)
  const alone = read.length > 0 ? sumOf(read.flatMap(({ shares, cash }) => [shares, cash])) : putIn(data.years, year)
  return {
    read,
    together,
    worth: together ? together.total : alone,
    pace: data.summary.year === year ? paceOf(data, month) : { usual: 0, soFar: 0, isUnknown: true },
  }
}

/**
 * What goes into savings and investments in a month: what is usual, and how much it was in the current month so far. Usual
 * is the average of the last 12 full months, or of those since the first time.
 */
export function paceOf({ entriesBefore, entries }, month) {
  const all = [...monthFlows(entriesBefore), ...monthFlows(entries)].map(({ invested }) => invested)
  const now = 11 + month
  const full = all.slice(now - MONTHS_BACK, now)
  const first = full.findIndex((invested) => invested !== 0)
  const counted = first === -1 ? [all[now]] : full.slice(first)
  return { usual: sumOf(counted) / counted.length, soFar: all[now] }
}

/** Everything that was put into savings and investments until now, less what was taken out again. */
export function putIn(years, thisYear) {
  return sumOf(years.filter(({ year }) => year <= thisYear).map(({ invested }) => invested))
}

/**
 * How far investments with this worth are on the way to a target at the end of a year.
 * share: 0.84 for 84%, months: those that are left, with the current one, perMonth: what each of them needs,
 * expected: the worth at the end of that year if the pace stays as it is, arrival: the month in which that is enough,
 * verdict: 'Behind' if it will not be enough, 'On track' if it will, and 'Ahead' if it will be well above or is there already
 */
export function progressOf({ year, amount }, worth, { usual, soFar, isUnknown }, now) {
  const have = Math.max(0, worth)
  const toGo = Math.max(0, sumOf([amount, -have]))
  const months = (year - now.year) * 12 + 13 - now.month
  const thisMonth = Math.max(0, usual - soFar) // what usually still comes
  const expected = usual > 0 ? sumOf([have, thisMonth, usual * (months - 1)]) : have
  let verdict = expected < amount ? 'Behind' : 'On track'
  if (toGo === 0 || expected / amount > WELL_ABOVE - A_BIT) verdict = 'Ahead'
  else if (isUnknown) verdict = null
  return {
    share: have / amount,
    toGo,
    months,
    perMonth: toGo / months,
    expected,
    arrival: toGo > 0 && expected >= amount ? monthAfter(now, Math.max(0, Math.ceil((toGo - thisMonth) / usual - A_BIT))) : null,
    verdict,
  }
}

function monthAfter({ year, month }, count) {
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
  const months = (year - now.year) * 12 + 12 - now.month + (now.day <= 15 ? 1 : 0)
  return [counted(Math.floor(months / 12), 'year'), counted(months % 12, 'month')].filter(Boolean).join(' ')
}

const counted = (number, unit) => number > 0 && `${number} ${unit}${number === 1 ? '' : 's'}`

/** "this month", "in August" or "in August 2029" */
export function arrivalInWords({ year, month }, now) {
  if (year === now.year) return month === now.month ? 'this month' : `in ${MONTHS[month - 1]}`
  return `in ${MONTHS[month - 1]} ${year}`
}
