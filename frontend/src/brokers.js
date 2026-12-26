// The brokers and the money in them. The backend decides which there are, what they are called, and reads them.

import { useEffect, useEffectEvent, useState } from 'react'
import * as api from './api.js'
import { sumOf } from './insights.js'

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
const SAMPLES = [
  { code: 'GROWW', label: 'Groww', shares: 184250, cash: 3420 },
  { code: 'INDMONEY', label: 'INDmoney', shares: 96400, cash: 1180 },
  { code: 'DHAN', label: 'Dhan', shares: 42300, cash: 8650 },
].map((broker) => ({ ...broker, connected: true, readAt: new Date().toISOString() }))

/** A broker the backend has gained since gets the first letter of its name. */
export const lookOf = ({ code, label }) => LOOKS[code] ?? { letters: label[0], color: '#cb9128' }

export const totalOf = ({ shares, cash }) => sumOf([shares, cash])

/** With a token, or with an API key, for which there may be one by now. */
export const canBeRead = ({ connected, hasKey }) => connected || hasKey

/**
 * The brokers as they were last read and, a moment later, as they are now. loads goes up whenever the page loads
 * its data again, which is another chance if this did not work the first time.
 */
export function useBrokers(loads, onSessionEnded, lookOnly) {
  const [list, setList] = useState(lookOnly ? SAMPLES : null) // null until they are known
  const [asking, setAsking] = useState(false)
  const [silent, setSilent] = useState([]) // the codes of those that did not answer the last time
  const [approving, setApproving] = useState(false) // whether the user has gone to a broker's page to approve access

  /** Takes over what the backend says about one of them. */
  function keep(broker) {
    setList((all) => all.map((old) => (old.code === broker.code ? broker : old)))
    setSilent((codes) => codes.filter((code) => code !== broker.code))
  }

  /** Reads all that can be read, at the same time. */
  async function ask(all = list) {
    setAsking(true)
    await Promise.all(all.filter(canBeRead).map(async ({ code }) => {
      try {
        keep(await api.readBroker(code))
      } catch (error) {
        if (error.status === 401) onSessionEnded()
        else setSilent((codes) => [...codes.filter((other) => other !== code), code])
      }
    }))
    setAsking(false)
  }

  const askAll = useEffectEvent(ask)
  const endSession = useEffectEvent(onSessionEnded)
  const missing = list === null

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

  return { list, asking, silent, areSamples: lookOnly, ask, askOnReturn: () => setApproving(true), keep }
}
