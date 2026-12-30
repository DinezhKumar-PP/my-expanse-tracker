import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  awaitedIn, isAwaiting, isJoint, lastOpened, ledgersFor, membersOf, newsOf, peopleOf, rememberOpened, sharedWith, titleOf,
} from './profiles.js'

const profile = (id, name, owner, ...others) => ({
  id, name, owner, members: [{ username: owner, joined: true }, ...others.map((username) => ({ username, joined: true }))],
})
const awaiting = (item, ...usernames) => ({ ...item, members: [...item.members, ...usernames.map((username) => ({ username, joined: false }))] })
const OWN = profile(1, '', 'asha')
const HOME = profile(2, 'Home', 'asha', 'ravi')

test('a profile is called by its name, and only by its owner too where that is unclear', () => {
  assert.deepEqual([isJoint(OWN), isJoint(HOME)], [false, true])
  assert.deepEqual([OWN, HOME].map((item) => titleOf(item, [OWN, HOME])), ['Just me', 'Home'])
  const theirs = profile(3, 'Home', 'mira', 'asha')
  assert.deepEqual([HOME, theirs].map((item) => titleOf(item, [OWN, HOME, theirs])), ['Home (asha)', 'Home (mira)'])
})

test('people are in a joint profile once they joined it, and stay in it with their entries', () => {
  const invited = awaiting(HOME, 'mira')
  assert.deepEqual([membersOf(invited), awaitedIn(invited)], [['asha', 'ravi'], ['mira']])
  assert.deepEqual(peopleOf(invited, [{ by: 'ravi' }, { by: 'tara' }, { by: 'tara' }]), ['asha', 'ravi', 'tara'])
})

test('a joint profile is awaiting the others until one of them has accepted', () => {
  const alone = profile(2, 'Home', 'asha')
  const says = (item, username = 'asha') => [sharedWith(item, username), isAwaiting(item)]
  assert.deepEqual(says(alone), ['Nobody invited yet', false])
  assert.deepEqual(says(awaiting(alone, 'ravi')), ['Awaiting ravi', true])
  assert.deepEqual(says(awaiting(alone, 'ravi', 'mira')), ['Awaiting 2 people', true])
  assert.deepEqual(says(awaiting(HOME, 'mira')), ['With ravi', false])
  assert.deepEqual(says(HOME, 'ravi'), ['With asha', false])
  assert.deepEqual(says(profile(2, 'Home', 'asha', 'ravi', 'mira')), ['With 2 others', false])
})

test('a new entry is for a joint profile first, and for one’s own ledger if it is chosen', () => {
  const TRIP = profile(3, 'Goa trip', 'mira', 'asha')
  const idsFor = (profiles, opened) => ledgersFor(profiles, opened).map(({ id }) => id)
  assert.deepEqual(idsFor([OWN], OWN), [1]) // there is nothing to ask
  assert.deepEqual(idsFor([OWN, HOME], HOME), [2, 1])
  assert.deepEqual(idsFor([OWN, HOME], OWN), [2, 1]) // also while one’s own is open
  assert.deepEqual([OWN, HOME, TRIP].map((opened) => idsFor([OWN, HOME, TRIP], opened)), [[2, 3, 1], [2, 3, 1], [3, 2, 1]])

  const waiting = awaiting(profile(4, 'Office', 'asha'), 'ravi') // is not in force before ravi accepts
  assert.deepEqual(idsFor([OWN, waiting], OWN), [1])
  assert.deepEqual(idsFor([OWN, waiting, HOME], OWN), [2, 1])
  assert.deepEqual(idsFor([OWN, HOME, waiting], waiting), [4, 2, 1]) // but whoever has it open writes in it
})

test('a page tells what the others did about invitations', () => {
  const known = (profiles, invitations = []) => ({ profiles, invitations })
  const alone = profile(2, 'Home', 'asha')
  const before = known([OWN, awaiting(alone, 'ravi')])
  assert.equal(newsOf(known([]), before), null)
  assert.equal(newsOf(before, before), null)
  assert.equal(newsOf(before, known([OWN, HOME])), 'ravi accepted and joined Home')
  assert.equal(newsOf(before, known([OWN, alone])), 'ravi is not joining Home')
  assert.equal(newsOf(known([OWN, HOME]), known([OWN, alone])), 'ravi is no longer in Home')
  const invitation = { id: 7, name: 'Goa trip', from: 'mira' }
  assert.equal(newsOf(before, known(before.profiles, [invitation])), 'mira invites you to Goa trip')
  assert.equal(newsOf(known(before.profiles, [invitation]), known([OWN, HOME], [invitation])), 'ravi accepted and joined Home')
})

test('each person goes on where they were, also in a browser that remembers nothing', () => {
  assert.equal(lastOpened('asha'), null)
  rememberOpened('asha', 2) // there is no localStorage here, which must not matter
  assert.equal(lastOpened('asha'), null)

  const kept = new Map()
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key),
  }
  rememberOpened('asha', 2)
  assert.deepEqual([lastOpened('asha'), lastOpened('ravi')], [2, null])
  rememberOpened('asha', null)
  assert.equal(lastOpened('asha'), null)
  delete globalThis.localStorage
})
