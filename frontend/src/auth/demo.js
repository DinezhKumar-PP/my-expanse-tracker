import * as api from '../api.js'

// Only set by .env.development, so that the demo buttons never reach a production build.
export const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD

/** The demo account is like any other: once its password has been changed, only the new one opens it. */
export const loginToDemo = () => api.login(DEMO_EMAIL, DEMO_PASSWORD)

export const DEMO_REFUSED = 'The demo account’s password was changed. Log in with the new one.'
export const NO_ANSWER = 'The server isn’t responding. Try again in a moment.'
