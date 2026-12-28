import assert from 'node:assert/strict'
import test from 'node:test'
import { appIn, isNewer, sizeText } from './versions.js'

test('the app says its version in the address, and everything else stays there', () => {
  assert.deepEqual(appIn('?app=1.0.7'), { version: '1.0.7', rest: '' })
  assert.deepEqual(appIn('?month=2026-12&payment=4&app=1.0.7'), { version: '1.0.7', rest: '?month=2026-12&payment=4' })
})

test('a browser says nothing about a version', () => {
  assert.deepEqual(appIn(''), { version: null, rest: '' })
  assert.deepEqual(appIn('?month=2026-12'), { version: null, rest: '?month=2026-12' })
  assert.equal(appIn('?app=<b>new</b>').version, null)
})

test('the last number says which version is newer', () => {
  assert.equal(isNewer('1.0.10', '1.0.9'), true)
  assert.equal(isNewer('1.1.10', '1.0.10'), false)
  assert.equal(isNewer('1.0.9', '1.0.10'), false)
})

test('a size in megabytes', () => {
  assert.equal(sizeText(1_912_345), '1.9 MB')
})
