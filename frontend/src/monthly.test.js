import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import {
  areIn, comingIn, dueSoon, monthAfter, nameOfMonth, nameOfOpen, paidMonths, paymentIn, paymentsIn, remindersFor, startOf, whenOf,
} from './monthly.js'

/** Runs a check as if it was noon on that day. */
function on(date, check) {
  const [y, m, d] = date.split('-').map(Number)
  mock.timers.enable({ apis: ['Date'], now: new Date(y, m - 1, d, 12) })
  try {
    check()
  } finally {
    mock.timers.reset()
  }
}

const monthly = (id, dueDay, amount, firstMonth, lastMonth = null, months = []) => ({ id, dueDay, amount, firstMonth, lastMonth, months })
const paid = (month, amount, paidOn, expenseId = 1) => ({ month, amount, paidOn, expenseId })
const own = (month, amount) => ({ month, amount, paidOn: null, expenseId: null })

const rent = monthly(1, 1, 18500, '2026-11', null, [paid('2026-11', 18000, '2026-11-01', 7), paid('2026-12', 18500, '2026-12-01', 9), own('2027-02', 19000)])
const power = monthly(2, 8, 1200, '2026-10', null, [own('2026-11', 0)])
const club = monthly(3, 31, 500, '2026-12', '2027-02')

const short = (payment) => payment && `${payment.item.id} ${payment.date} ${payment.amount} ${payment.state}`

test('a month is paid, due, overdue, ahead, or has nothing to pay', () => {
  on('2026-12-26', () => {
    assert.deepEqual(paymentsIn([rent, power, club], '2026-12').map(short), ['1 2026-12-01 18500 paid', '2 2026-12-08 1200 overdue', '3 2026-12-31 500 due'])
    assert.deepEqual(paymentsIn([rent, power, club], '2026-11').map(short), ['1 2026-11-01 18000 paid', '2 2026-11-08 0 nothing'])
    assert.deepEqual(paymentsIn([rent, power, club], '2027-02').map(short), ['1 2027-02-01 19000 ahead', '2 2027-02-08 1200 ahead', '3 2027-02-28 500 ahead'])
    assert.deepEqual([paymentIn(club, '2026-11'), paymentIn(club, '2027-03'), short(paymentIn(rent, '2100-12'))], [null, null, '1 2100-12-01 18500 ahead'])
  })
  on('2026-12-08', () => assert.equal(paymentIn(power, '2026-12').state, 'due'))
  on('2026-12-09', () => assert.equal(paymentIn(power, '2026-12').state, 'overdue'))
})

test('the bell counts what is overdue and due within three days, also in the next month', () => {
  const soon = (date) => {
    let found
    on(date, () => { found = dueSoon([rent, power, club]).map(short) })
    return found
  }
  const left = ['2 2026-10-08 1200 overdue', '2 2026-12-08 1200 overdue']
  assert.deepEqual(soon('2026-12-27'), left)
  assert.deepEqual(soon('2026-12-28'), [...left, '3 2026-12-31 500 due'])
  assert.deepEqual(soon('2026-12-29'), [...left, '3 2026-12-31 500 due', '1 2027-01-01 18500 ahead'])
  assert.deepEqual(dueSoon([]), [])
})

test('the reminders are about the month on screen, and today’s also about what was left before', () => {
  const items = [rent, power, club]
  const reminders = (year, month) => remindersFor(items, { year, month }).map(short)
  on('2026-12-26', () => {
    const open = ['2 2026-10-08 1200 overdue', '2 2026-12-08 1200 overdue', '3 2026-12-31 500 due']
    assert.deepEqual([reminders(2026, 12), reminders(2026, null)], [open, open])
    assert.deepEqual(reminders(2026, 10), ['2 2026-10-08 1200 overdue'])
    assert.deepEqual(reminders(2026, 11), []) // paid, or nothing to pay
    assert.deepEqual(reminders(2027, 1), ['1 2027-01-01 18500 ahead', '2 2027-01-08 1200 ahead', '3 2027-01-31 500 ahead'])
    assert.deepEqual(reminders(2027, null).length, 12 + 12 + 2)
    assert.deepEqual(reminders(2027, null).slice(2, 6), ['3 2027-01-31 500 ahead', '1 2027-02-01 19000 ahead', '2 2027-02-08 1200 ahead', '3 2027-02-28 500 ahead'])
    assert.deepEqual([reminders(2025, null), reminders(2026, 9)], [[], []])
  })
  on('2027-01-02', () => {
    assert.deepEqual(reminders(2026, null), ['2 2026-10-08 1200 overdue', '2 2026-12-08 1200 overdue', '3 2026-12-31 500 overdue'])
    assert.deepEqual(reminders(2027, 1).slice(-3), ['1 2027-01-01 18500 overdue', '2 2027-01-08 1200 due', '3 2027-01-31 500 due'])
  })
})

test('a period has the next payment of each, and what is paid and still to come in it', () => {
  const items = [rent, power, club]
  const coming = (year, month) => {
    const { next, ...sums } = comingIn(items, { year, month })
    return { next: next.map(short), ...sums }
  }
  on('2026-12-26', () => {
    assert.deepEqual(coming(2027, 1), {
      next: ['1 2027-01-01 18500 ahead', '2 2027-01-08 1200 ahead', '3 2027-01-31 500 ahead'], month: '2027-01', paid: 0, open: 20200, soon: 20200,
      hasEstimates: true,
    })
    // What was left over from October is not a part of this month
    assert.deepEqual(coming(2026, 12), {
      next: ['2 2026-12-08 1200 overdue', '3 2026-12-31 500 due'], month: '2026-12', paid: 18500, open: 1700, soon: 1700,
      hasEstimates: false,
    })
    assert.deepEqual(coming(2026, null), {
      next: ['2 2026-10-08 1200 overdue', '3 2026-12-31 500 due'], month: '2026-12', paid: 36500, open: 2900, soon: 1700,
      hasEstimates: false,
    })
    // Each of them once, and all of their months in the sum. February has a rent of its own, and the club ends with it
    assert.deepEqual(coming(2027, null), {
      next: ['1 2027-01-01 18500 ahead', '2 2027-01-08 1200 ahead', '3 2027-01-31 500 ahead'],
      month: '2027-01', paid: 0, open: 11 * 18500 + 19000 + 12 * 1200 + 2 * 500, soon: 20200, hasEstimates: true,
    })
    assert.deepEqual(coming(2026, 11), { next: [], month: undefined, paid: 18000, open: 0, soon: 0, hasEstimates: false })
    assert.deepEqual(coming(2025, null), { next: [], month: undefined, paid: 0, open: 0, soon: 0, hasEstimates: false })
  })
  // The next month of one that was paid ahead comes after those of the others
  on('2026-12-30', () => {
    const ahead = { ...rent, months: [...rent.months, paid('2027-01', 18500, '2027-01-01', 11)] }
    const { next, month, soon } = comingIn([ahead, power], { year: 2027, month: null })
    assert.deepEqual([next.map(short), month, soon], [['2 2027-01-08 1200 ahead', '1 2027-02-01 19000 ahead'], '2027-01', 1200])
  })
})

test('what is still open is an estimate as long as some of it is ahead', () => {
  const items = [rent, power, club]
  const name = (date, year, month = null, of = items) => {
    let found
    on(date, () => { found = nameOfOpen(comingIn(of, { year, month }), { year, month }) })
    return found
  }
  assert.deepEqual([name('2026-12-26', 2027), name('2026-12-26', 2027, 1)], ['Estimated for 2027', 'Estimated for January'])
  assert.deepEqual([name('2026-12-26', 2026), name('2026-12-26', 2026, 12)], ['Still to pay for 2026', 'Still to pay for December'])
  assert.equal(name('2027-03-05', 2026), 'Still to pay for 2026') // it is over, but something was never paid

  // While a year goes on, the months ahead of it are estimates
  const ahead = { ...rent, months: [...rent.months, paid('2027-01', 18500, '2027-01-01', 11)] }
  assert.deepEqual([name('2027-01-02', 2027), name('2027-01-02', 2027, null, [ahead])], ['Estimated for 2027', 'Estimated for the rest of 2027'])
  assert.deepEqual([name('2027-01-02', 2027, 1), name('2027-12-02', 2027)], ['Still to pay for January', 'Still to pay for 2027'])
  // It can be paid ahead as well
  assert.equal(name('2026-12-26', 2027, 1, [ahead, power]), 'Estimated for the rest of January')
})

test('it says when something is due, or was paid', () => {
  on('2026-12-26', () => {
    const said = (state, date) => whenOf({ state, date }).replace('\u00a0', ' ')
    assert.deepEqual([said('due', '2026-12-26'), said('due', '2026-12-27'), said('due', '2026-12-28')], ['Due today', 'Due tomorrow', 'Due 28 Dec'])
    assert.deepEqual([said('overdue', '2026-11-05'), said('overdue', '2025-12-31')], ['Overdue since 5 Nov', 'Overdue since 31 Dec 2025'])
    assert.deepEqual([said('ahead', '2027-01-01'), said('paid', '2026-12-01'), said('nothing', '2026-12-01')], ['Due 1 Jan', 'Paid on 1 Dec', 'Nothing to pay'])
  })
})

test('a year has a place as soon as something comes back in it', () => {
  assert.deepEqual([2025, 2026, 2027, 2028].map((year) => areIn([club], year)), [false, true, true, false])
  assert.deepEqual([areIn([rent, club], 2028), areIn([], 2026)], [true, false])
})

test('an expense that was paid for a month is known by its id', () => {
  const found = paidMonths([rent, power])
  assert.deepEqual([...found].map(([id, { item, month }]) => [id, item.id, month]), [[7, 1, '2026-11'], [9, 1, '2026-12']])
})

test('what is due by today counts as paid when it starts, and the rest gets reminders', () => {
  on('2026-12-26', () => {
    assert.deepEqual(startOf('2026-12-26', null), { paidUntil: '2026-12', next: '2027-01' })
    assert.deepEqual(startOf('2026-12-27', null), { paidUntil: null, next: '2026-12' })
    assert.deepEqual(startOf('2026-09-05', null), { paidUntil: '2026-12', next: '2027-01' })
    assert.deepEqual(startOf('2026-09-30', null), { paidUntil: '2026-11', next: '2026-12' })
    assert.deepEqual(startOf('2026-09-05', '2026-10'), { paidUntil: '2026-10', next: null })
    assert.deepEqual(startOf('2026-12-26', '2026-12'), { paidUntil: '2026-12', next: null })
    assert.deepEqual(startOf('2027-03-01', '2027-03'), { paidUntil: null, next: '2027-03' })
  })
  on('2026-02-28', () => assert.deepEqual(startOf('2025-12-31', null), { paidUntil: '2026-02', next: '2026-03' })) // on its last day
})

test('months are counted across years, and named with the year when it is not this one', () => {
  assert.deepEqual([monthAfter('2026-12'), monthAfter('2026-01', -1), monthAfter('2026-12', 14)], ['2027-01', '2025-12', '2028-02'])
  on('2026-12-26', () => assert.deepEqual(['2026-12', '2027-01'].map(nameOfMonth), ['December', 'January 2027']))
})
