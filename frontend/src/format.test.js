import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from './calendar.js'
import { amountIn, dayAndTime, dayName, figure, inUnits, numberIn, shortDate, shortMoney, timeOrDay, today } from './format.js'

test('short amounts keep their sign', () => {
  assert.equal(shortMoney(274000), '₹2.74L')
  assert.equal(shortMoney(0), '₹0')
  assert.equal(shortMoney(-45000), '-₹45K')
})

test('figures have two decimals or none', () => {
  assert.deepEqual([12400000, 12400050, 0, -5].map((paise) => figure(paise, true)), ['1,24,000.00', '1,24,000.50', '0.00', '-0.05'])
  assert.deepEqual([12400000, 100, 0].map((paise) => figure(paise, false)), ['1,24,000', '1', '0'])
})

test('the days around today have names, the others their weekday', () => {
  const near = [-1, 0, 1].map((days) => addDays(today(), days))
  assert.deepEqual(near.map(dayName), near.map((date, i) => `${['Yesterday', 'Today', 'Tomorrow'][i]}, ${shortDate({ date })}`))
  assert.equal(dayName('2020-12-25'), 'Fri, 25 Dec')
})

test('a number and a unit make an amount', () => {
  const amounts = (unit) => ['5', '3.5', '0.75', '1.', '.5', '1.005', '0', '', '.'].map((number) => amountIn({ number, unit }))
  assert.deepEqual(amounts('thousands'), [5000, 3500, 750, 1000, 500, 1005, 0, null, null])
  assert.deepEqual(amounts('lakhs'), [500000, 350000, 75000, 100000, 50000, 100500, 0, null, null])
  assert.deepEqual(amounts('crores'), [50000000, 35000000, 7500000, 10000000, 5000000, 10050000, 0, null, null])
  assert.equal(amountIn({ number: '1.2345678', unit: 'thousands' }), 1234.57) // to the paisa
})

test('an amount turns into the largest unit that fits, and back into the same amount', () => {
  const amounts = [500, 5000, 99999, 100000, 350000, 387500, 700000.5, 10000000, 12500000, 9999999999.99]
  const typed = amounts.map(inUnits)
  assert.deepEqual(typed.map(({ number, unit }) => `${number} ${unit}`), [
    '0.5 thousands', '5 thousands', '99.999 thousands', '1 lakhs', '3.5 lakhs', '3.875 lakhs', '7.000005 lakhs',
    '1 crores', '1.25 crores', '999.999999999 crores',
  ])
  assert.deepEqual(typed.map(amountIn), amounts)
})

test('a box for numbers keeps nothing but a number', () => {
  assert.deepEqual(['5', '5.', '.5', '1.2.3', '₹5,00,000.50', '5 lakhs', '-7', 'abc', '', '12345678901234'].map(numberIn),
    ['5', '5.', '.5', '1.23', '500000.50', '5', '7', '', '', '123456789012'])
})

test('something of today has a time, anything older a day', () => {
  const now = new Date()
  const justAfterMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5)
  const justBefore = new Date(justAfterMidnight.getTime() - 10 * 60 * 1000)
  assert.match(timeOrDay(justAfterMidnight.toISOString()), /^12:05\sam$/)
  assert.match(timeOrDay(justBefore.toISOString()), /^\d{1,2} \p{L}+$/u)
})

test('a change is given with its day and time', () => {
  const { day, time } = dayAndTime(new Date(2026, 0, 5, 17, 2).toISOString())
  assert.equal(day, '5\u00a0Jan 2026')
  assert.match(time, /^5:02\spm$/)
})
