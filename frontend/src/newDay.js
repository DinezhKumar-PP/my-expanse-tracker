import { useEffect, useEffectEvent } from 'react'
import { today } from './format.js'

const LOOK_EVERY_MS = 60_000

/** Tells a page that stays open overnight when a new day has started, and which date it was before. */
export function useNewDay(onNewDay) {
  const tell = useEffectEvent(onNewDay)

  useEffect(() => {
    let date = today()
    function look() {
      if (document.hidden || date === today()) return
      const before = date
      date = today()
      tell(before)
    }
    const timer = setInterval(look, LOOK_EVERY_MS)
    document.addEventListener('visibilitychange', look) // timers rest while a phone shows something else
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
}
