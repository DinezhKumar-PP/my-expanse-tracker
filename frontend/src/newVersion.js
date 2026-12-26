import { useEffect, useEffectEvent } from 'react'

const LOOK_EVERY_MS = 60_000

/** The files that a page is made of. A file that was changed has a new name. There are none during development. */
const filesOf = (html) => html.match(/\/assets\/[\w.-]+/g) ?? []

const running = filesOf(document.head.innerHTML)

/** Whether loading the page again would lose something: an open form, a search, a login that was begun, or the place on the website. */
const isBusy = () => document.querySelector('dialog[open], input:focus') !== null
  || [...document.querySelectorAll('form input')].some((input) => input.value)
  || (document.querySelector('.site') !== null && scrollY > innerHeight)

/** What was on screen when the page was loaded again for a new version. Null if somebody opened it. */
export const placeBefore = () => history.state?.place ?? null

/**
 * A page that stays open goes on with the version of the app it was opened with. This loads it again once there is a newer
 * one, but not in the middle of something. The place says what is on screen, so that it can go on there.
 */
export function useNewVersion(place) {
  const loadAgain = useEffectEvent((files) => {
    history.replaceState({ place, files }, '')
    location.reload()
  })

  useEffect(() => {
    const loadedFor = history.state?.files // if the page still runs others, loading it again and again won't help
    if (history.state) history.replaceState(null, '')

    async function look() {
      if (document.hidden) return
      const files = await newestFiles()
      const isNewer = files.some((file) => !running.includes(file)) && files.join() !== loadedFor
      if (isNewer && !isBusy()) loadAgain(files.join())
    }
    look()
    const timer = setInterval(look, LOOK_EVERY_MS)
    document.addEventListener('visibilitychange', look) // timers rest while a phone shows something else
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
}

async function newestFiles() {
  try {
    const response = await fetch('/', { cache: 'no-store' })
    return response.ok ? filesOf(await response.text()) : []
  } catch {
    return [] // no connection. There is a next time.
  }
}
