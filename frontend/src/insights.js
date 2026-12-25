// What the overview and the spending wheel say about a year, worked out from its ledger entries.
// Amounts are added up in paise, which keeps the sums exact, and returned in rupees.

import { dayOfYear, daysIn, monthOf } from './format.js'

const toPaise = (rupees) => Math.round(rupees * 100)
const clamp = (number) => Math.min(1, Math.max(0, number))

export const sumOf = (amounts) => amounts.reduce((paise, amount) => paise + toPaise(amount), 0) / 100

/** Adds up entries in groups: groupOf gives an entry's place in the list. */
function flows(entries, length, groupOf) {
  const list = Array.from({ length }, () => ({ cameIn: 0, wentOut: 0, count: 0 }))
  for (const entry of entries) {
    const flow = list[groupOf(entry)]
    flow[entry.type === 'income' ? 'cameIn' : 'wentOut'] += toPaise(entry.amount)
    flow.count += 1
  }
  return list.map(({ cameIn, wentOut, count }) =>
    ({ cameIn: cameIn / 100, wentOut: wentOut / 100, kept: (cameIn - wentOut) / 100, count }))
}

/** What came in, went out and was kept over the whole year. */
export const yearFlow = (entries) => flows(entries, 1, () => 0)[0]

/** The same for each month, January first. */
export const monthFlows = (entries) => flows(entries, 12, (entry) => monthOf(entry) - 1)

/** The same for each day, 1 January first. */
export const dayFlows = (entries, year) => flows(entries, daysIn(year), (entry) => dayOfYear(entry.date) - 1)

/** 0.31 when ₹31 of every ₹100 that came in was kept. Below zero when more went out, null without income. */
export function keptShare({ cameIn, kept }) {
  return cameIn > 0 ? kept / cameIn : null
}

/** How far along kept money is towards a share that is hard to beat. 0 is nothing kept, 1 is 60% or more. */
export function brightness(flow) {
  return clamp((keptShare(flow) ?? 0) / 0.6)
}

/** How high the sun stands over the lake: 0 is night and 1 is full day. The first rupees kept lift it fastest. */
export const sunHeight = (flow) => brightness(flow) ** 0.7

/** How full a month's glass is. It holds what came in that month or, without income, what usually goes out. */
export function glassOf(months, month) {
  const { cameIn, wentOut } = months[month - 1]
  if (cameIn > 0) return { holds: cameIn, isIncome: true, share: wentOut / cameIn }
  const spending = months.filter((flow) => flow.wentOut > 0)
  const usual = spending.reduce((total, flow) => total + flow.wentOut, 0) / (spending.length || 1)
  return { holds: usual, isIncome: false, share: usual > 0 ? wentOut / usual : 0 }
}

/** The next round sum above a balance: 4,68,243 climbs to 5,00,000. */
export function nextRoundSum(balance) {
  if (balance < 0) return 0
  if (balance < 1000) return 1000
  const unit = 10 ** Math.floor(Math.log10(balance))
  const step = balance < 2 * unit ? unit / 2 : unit
  return (Math.floor(balance / step) + 1) * step
}

/**
 * The climb on the mountain card. A finished year climbs from its opening to its closing balance. This year
 * climbs to the next round sum, or back to where it began when the balance has slipped below that.
 */
export function climbOf({ opening, balance, lowest, finished }) {
  const slipped = balance < opening
  if (finished) return { from: opening, to: balance, progress: slipped ? 0 : 1, slipped, left: 0 }
  const from = slipped ? Math.min(lowest, balance) : opening
  const to = slipped ? opening : nextRoundSum(balance)
  return { from, to, progress: to > from ? clamp((balance - from) / (to - from)) : 0, slipped, left: to - balance }
}

/** The expense that was written down most often, with the details it had last time. Null if none came back. */
export function mostRepeated(entries) {
  const habits = new Map()
  for (const entry of entries) {
    if (entry.type === 'income') continue
    const key = `${entry.category} ${entry.description.trim().toLowerCase()}`
    const count = (habits.get(key)?.count ?? 0) + 1
    habits.set(key, { entry, count })
  }
  const [favourite] = [...habits.values()].sort((a, b) => b.count - a.count)
  return favourite?.count > 1 ? favourite : null
}

/** One category over a year: what each month cost, and its largest expense. */
export function categoryYear(entries, category) {
  const own = entries.filter((entry) => entry.category === category)
  const largest = own.reduce((top, entry) => (!top || entry.amount > top.amount ? entry : top), null)
  return { months: monthFlows(own).map((flow) => flow.wentOut), largest, count: own.length }
}
