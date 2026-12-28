// The app for Android phones shows this same page, full screen (see the folder android). When it opens the page, it says which
// version it is: /?app=1.0.7. The last number goes up by one with every new version.

const VERSION = /^\d+\.\d+\.(\d+)$/

/** What an address says about the app: its version, or null, and the search that is left without it. */
export function appIn(search) {
  const parts = new URLSearchParams(search)
  const version = parts.get('app')
  parts.delete('app')
  return { version: VERSION.test(version) ? version : null, rest: parts.size > 0 ? `?${parts}` : '' }
}

export const isNewer = (version, other) => Number(version.match(VERSION)[1]) > Number(other.match(VERSION)[1])

/** 1.9 MB */
export const sizeText = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`
