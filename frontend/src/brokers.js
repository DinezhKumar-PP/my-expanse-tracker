// The brokers and the money in them. The backend decides which there are, what they are called, and reads them.

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import * as api from './api.js'
import { sumOf } from './insights.js'
import { useNewDay } from './newDay.js'

const FIRST_RETRY_MS = 20_000

// What each looks like, and where it hands out tokens. Next to each other, these colours stay easy to tell apart
// for colour-blind people too. Check again when changing one.
const LOOKS = {
  GROWW: {
    letters: 'G',
    color: '#1bb690',
    wantsKey: true, // with its secret. It lasts, but needs the user's approval every day, on the same page
    page: 'https://groww.in/trade-api/api-keys',
    path: 'On groww.in: Generate API key, approve it daily',
  },
  INDMONEY: {
    letters: 'IN',
    color: '#8b7bf0',
    page: 'https://www.indstocks.com/app/api-trading/access-tokens',
    path: 'On indstocks.com: API trading, Access tokens',
  },
  DHAN: {
    letters: 'D',
    color: '#e0709a',
    page: 'https://web.dhan.co',
    path: 'On web.dhan.co: Profile, Trading & Data APIs',
  },
}

/** What visitors see in the demo account, where the backend tells them nothing about brokers. */
export const SAMPLES = [
  { code: 'GROWW', label: 'Groww', shares: 184250, cash: 3420 },
  { code: 'INDMONEY', label: 'INDmoney', shares: 96400, cash: 1180 },
  { code: 'DHAN', label: 'Dhan', shares: 42300, cash: 8650 },
].map((broker) => ({ ...broker, connected: true, readAt: new Date().toISOString() }))

/** A broker the backend has gained since gets the first letter of its name. */
export const lookOf = ({ code, label }) => LOOKS[code] ?? { letters: label[0], color: '#cb9128' }

export const totalOf = ({ shares, cash }) => sumOf([shares, cash])

/** With a token, or with an API key, for which there may be one by now. */
export const canBeRead = ({ connected, hasKey }) => connected || hasKey

/** Whether there is anything to say about it: an amount, or what is needed before there is one. */
export const isInUse = (broker) => broker.readAt !== null || canBeRead(broker)

/**
 * Why there is no more than the last known amount of a broker: it is 'silent', its token has 'expired', or it was 'missed'
 * because the backend could not be reached. Null if the amount is up to date.
 */
export function lagOf({ connected, silent, missed }) {
  if (silent) return 'silent'
  if (!connected) return 'expired'
  return missed ? 'missed' : null
}

/**
 * The brokers with their last known amounts and, a moment later, as they are now. Where that does not work the last known
 * amounts stay, and it tries again after a while. loads goes up whenever the page loads its data again, which is another
 * chance to find out which brokers there are.
 */
export function useBrokers(loads, onSessionEnded, lookOnly) {
  const [list, setList] = useState(lookOnly ? SAMPLES : null) // null until they are known
  const [asking, setAsking] = useState(false)
  const [approving, setApproving] = useState(false) // whether the user has gone to a broker's page to approve access
  const retries = useRef(0) // in a row that did not work

  const replace = (code, by) => setList((all) => all.map((broker) => (broker.code === code ? by(broker) : broker)))
  /** Takes over what the backend says about one of them. */
  const keep = (broker) => replace(broker.code, () => broker)

  /** Reads all that can be read, at the same time. */
  async function ask(all = list) {
    setAsking(true)
    await Promise.all(all.filter(canBeRead).map(async ({ code }) => {
      try {
        keep(await api.readBroker(code))
      } catch (error) {
        if (error.status === 401) onSessionEnded()
        else replace(code, (broker) => ({ ...broker, missed: true }))
      }
    }))
    setAsking(false)
  }

  const askAll = useEffectEvent(ask)
  const endSession = useEffectEvent(onSessionEnded)
  const missing = list === null
  const isBehind = !missing && list.some(({ silent, missed }) => silent || missed)

  useEffect(() => {
    if (!missing) return
    let outdated = false
    api.brokers()
      .then((all) => {
        if (outdated) return
        setList(all)
        askAll(all)
      })
      .catch((error) => { if (error.status === 401 && !outdated) endSession() })
    return () => { outdated = true }
  }, [loads, missing])

  useEffect(() => {
    if (!approving) return
    const comeBack = () => {
      if (document.visibilityState !== 'visible') return
      setApproving(false)
      askAll()
    }
    document.addEventListener('visibilitychange', comeBack)
    return () => document.removeEventListener('visibilitychange', comeBack)
  }, [approving])

  useNewDay(() => { if (!missing && !lookOnly) ask() }) // a page that stays open must not show yesterday's amounts as today's

  // Each pause is twice as long as the one before, because the brokers only answer so many requests a day
  useEffect(() => {
    if (!isBehind) retries.current = 0
    if (!isBehind || asking) return
    const timer = setTimeout(() => {
      retries.current += 1
      askAll()
    }, FIRST_RETRY_MS * 2 ** retries.current)
    return () => clearTimeout(timer)
  }, [isBehind, asking])

  return { list, asking, areSamples: lookOnly, ask, askOnReturn: () => setApproving(true), keep }
}
