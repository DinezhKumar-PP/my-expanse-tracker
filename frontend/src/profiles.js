// The ledger that is open: one's own, or a joint profile that several people keep together.

import { useEffect, useEffectEvent } from 'react'
import * as api from './api.js'

const LOOK_EVERY_MS = 20_000
const UNUSED_MS = 15 * 60_000

// One for each of the ten people that a joint profile has room for. Next to each other they stay easy to tell apart, for
// colour-blind people too, above all the first two. Check again when changing one.
const COLORS = ['#3a9ff0', '#d68a26', '#d9588f', '#97a022', '#23a5c0', '#e2653a', '#d65fc0', '#55a83a', '#8f7ff5', '#12a98a']
const NO_LONGER_IN_IT = '#8e9abb'

const keyOf = (username) => `profile of ${username}`

/** The id of the joint profile that someone had open the last time in this browser. Null for their own. */
export function lastOpened(username) {
  try {
    return Number(localStorage.getItem(keyOf(username))) || null
  } catch {
    return null // this browser remembers nothing
  }
}

export function rememberOpened(username, id) {
  try {
    if (id) localStorage.setItem(keyOf(username), id)
    else localStorage.removeItem(keyOf(username))
  } catch {
    // then it starts with their own the next time
  }
}

export const isJoint = ({ name }) => name !== ''

/** What a profile is called. Two friends can both have a joint one with the same name, so then it says whose it is. */
export function titleOf(profile, profiles) {
  if (!isJoint(profile)) return 'Just me'
  const isUnclear = profiles.some(({ id, name }) => id !== profile.id && name === profile.name)
  return isUnclear ? `${profile.name} (${profile.owner})` : profile.name
}

/** The usernames of those who can use a profile. */
export const membersOf = ({ members }) => members.filter(({ joined }) => joined).map(({ username }) => username)

/** The usernames of those who were invited, but have not accepted yet. Until then they see nothing of it. */
export const awaitedIn = ({ members }) => members.filter(({ joined }) => !joined).map(({ username }) => username)

/** Someone's colour in a joint profile. It goes by who was invited first, so that everyone sees the same one, wherever it is. */
export function colorOf({ members }, username) {
  return COLORS[members.findIndex((member) => member.username === username)] ?? NO_LONGER_IN_IT
}

/** "ravi sees", "the others see" or "everyone who joins sees": who gets to see what someone adds of their own. */
export function whoSees(profile, username) {
  const others = membersOf(profile).filter((name) => name !== username)
  if (others.length === 0) return 'everyone who joins sees'
  return others.length === 1 ? `${others[0]} sees` : 'the others see'
}

/** Whom someone shares a joint profile with. As long as nobody has accepted, it is still awaiting them. */
export function sharedWith(profile, username) {
  const others = membersOf(profile).filter((name) => name !== username)
  const awaited = awaitedIn(profile)
  if (others.length > 0) return `With ${others.length === 1 ? others[0] : `${others.length} others`}`
  if (awaited.length > 0) return `Awaiting ${awaited.length === 1 ? awaited[0] : `${awaited.length} people`}`
  return 'Nobody invited yet'
}

export const isAwaiting = (profile) => membersOf(profile).length === 1 && awaitedIn(profile).length > 0

/** The same, and of those who left but still have some of these entries. */
export const peopleOf = (profile, entries) => [...new Set([...membersOf(profile), ...entries.map(({ by }) => by)])]

/**
 * The ledgers that a new entry can be for, the likeliest first: the joint profile that is open, then the other joint ones, and
 * one's own at the end. One that nobody else has joined is not in force yet, so it is only among them while it is open.
 */
export function ledgersFor(profiles, opened) {
  const isOpen = ({ id }) => id === opened.id
  const joint = profiles.filter((item) => isJoint(item) && (isOpen(item) || membersOf(item).length > 1))
  return [...joint.filter(isOpen), ...joint.filter((item) => !isOpen(item)), profiles.find((item) => !isJoint(item))]
}

/** What others did about invitations and joint profiles, in words. Null if they did nothing. */
export function newsOf(before, after) {
  if (before.profiles.length === 0) return null // the page has only just been opened
  const news = after.invitations
    .filter(({ id }) => !before.invitations.some((old) => old.id === id))
    .map(({ name, from }) => `${from} invites you to ${name}`)
  for (const { id, name, members } of after.profiles) {
    const old = before.profiles.find((profile) => profile.id === id)
    for (const { username, joined } of old?.members ?? []) {
      const now = members.find((member) => member.username === username)
      if (!now) news.push(joined ? `${username} is no longer in ${name}` : `${username} is not joining ${name}`)
      else if (now.joined && !joined) news.push(`${username} accepted and joined ${name}`)
    }
  }
  return news.join('. ') || null
}

/**
 * Asks every now and then for the profiles, and as soon as the page comes back to the front, because the others may have done
 * something. The answer is left out if what is known was changed here while it was on its way. A page that nobody uses stops
 * asking, because that would keep its login from ever expiring.
 */
export function useRegularLook(known, onAnswer, onSessionEnded) {
  const answer = useEffectEvent((latest, before) => { if (known === before) onAnswer(latest) })
  const onLook = useEffectEvent(async () => {
    const before = known
    try {
      answer(await api.profiles(), before)
    } catch (error) {
      if (error.status === 401) onSessionEnded()
    }
  })

  useEffect(() => {
    let usedAt = Date.now()
    const isUnused = () => Date.now() - usedAt > UNUSED_MS
    function use() {
      const wasUnused = isUnused()
      usedAt = Date.now()
      if (wasUnused) onLook()
    }
    function comeBack() {
      if (document.hidden) return
      usedAt = Date.now()
      onLook()
    }
    const timer = setInterval(() => { if (!document.hidden && !isUnused()) onLook() }, LOOK_EVERY_MS)
    document.addEventListener('visibilitychange', comeBack)
    document.addEventListener('pointerdown', use)
    document.addEventListener('keydown', use)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', comeBack)
      document.removeEventListener('pointerdown', use)
      document.removeEventListener('keydown', use)
    }
  }, [])
}
