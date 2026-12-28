import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lightAt } from './day.js'
import { lampsAt } from './lamps.js'

const SHORE = 0.26
const HALF_WIDTH = 0.27

/** All lamps at this hour as { x, y, bright, size }, a few seconds after the page was opened. */
function lampsOf(hour, sunIsUp = 0, seconds = 12) {
  const values = [...lampsAt(seconds, lightAt(hour), sunIsUp, HALF_WIDTH, SHORE)]
  return Array.from({ length: values.length / 4 }, (_, index) => {
    const [x, y, bright, size] = values.slice(index * 4)
    return { x, y, bright, size }
  })
}

test('by day, and while the sun is still up, there are no lamps', () => {
  for (const lamps of [lampsOf(9), lampsOf(14), lampsOf(17.5, 1)]) assert.ok(lamps.every(({ bright }) => bright === 0))
})

test('after sunset the lamps float on the water, and at night they are fireflies above the shore', () => {
  const onTheWater = lampsOf(18.4)
  assert.equal(onTheWater.length, 16)
  assert.ok(onTheWater.every(({ y, bright, size }) => y < SHORE && y > SHORE - 0.16 && bright > 0.5 && size > 0))
  assert.ok(lampsOf(22).every(({ y, size }) => y > SHORE - 0.01 && y < SHORE + 0.13 && size === 0))
})

test('they are spread over the whole width of the screen', () => {
  const across = lampsOf(22).map(({ x }) => x / HALF_WIDTH).sort((a, b) => a - b)
  assert.ok(across[0] < -0.6 && across.at(-1) > 0.6)
  assert.ok(across.slice(1).every((x, index) => x - across[index] < 0.5))
})
