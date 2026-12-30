import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asManyAsFit, heightsOf } from './layers.js'

const rounded = (heights) => heights.map((height) => Math.round(height * 1000) / 1000)

test('layers share the height like their amounts', () => {
  assert.deepEqual(rounded(heightsOf([300, 100], 1)), [0.75, 0.25])
  assert.deepEqual(rounded(heightsOf([300, 100], 0.4)), [0.3, 0.1])
  assert.deepEqual(rounded(heightsOf([80], 0.5)), [0.5])
})

test('there is nothing without an amount', () => {
  assert.deepEqual(heightsOf([0, 0], 1), [0, 0])
  assert.deepEqual(heightsOf([5, 7], 0), [0, 0])
  assert.deepEqual(heightsOf([], 1), [])
  assert.deepEqual(rounded(heightsOf([100, 0, -50], 1)), [1, 0, 0])
})

test('nothing gets lost when there are more parts than layers', () => {
  const parts = Array.from({ length: 12 }, (_, index) => ({ color: `#00000${index % 10}`, amount: index === 10 ? -5 : 1 }))
  assert.equal(asManyAsFit(parts.slice(0, 10)).length, 10)
  const painted = asManyAsFit(parts)
  assert.deepEqual([painted.length, painted.at(-1)], [10, { color: '#000001', amount: 2 }])
})

test('a small layer can still be seen, and the glass does not overflow', () => {
  assert.deepEqual(rounded(heightsOf([1], 0.0001, 0.05)), [0.05])
  const [large, small] = heightsOf([1000000, 1], 1, 0.05)
  assert.ok(small > 0.04 && small < 0.06)
  assert.ok(Math.abs(large + small - 1) < 1e-9)
  assert.deepEqual(rounded(heightsOf([1, 1], 0.0001, 0.05)), [0.05, 0.05])
})
