// Every call to the backend. The login itself is an HttpOnly cookie that only the browser handles;
// requests that change data must also send back the token from the XSRF-TOKEN cookie.

export class ApiError extends Error {
  constructor(status, errors = {}) {
    super(`Request failed with status ${status}`)
    this.status = status
    this.errors = errors // { field: message } for form errors
  }
}

function csrfToken() {
  return document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1]
}

async function request(method, path, body) {
  const headers = {}
  let payload
  if (body instanceof URLSearchParams) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  if (method !== 'GET') {
    if (!csrfToken()) await fetch('/api/auth/me') // any request hands out a new token
    headers['X-XSRF-TOKEN'] = csrfToken() ?? ''
  }

  const response = await fetch(`/api${path}`, { method, headers, body: payload })
  const isJson = response.headers.get('Content-Type')?.includes('json')
  const data = isJson ? await response.json() : null
  if (!response.ok) throw new ApiError(response.status, data?.errors)
  return data
}

export const me = () => request('GET', '/auth/me')
export const register = (account) => request('POST', '/auth/register', account)
export const logout = () => request('POST', '/auth/logout')
export const changePassword = (passwords) => request('PUT', '/auth/password', passwords)

export async function login(emailOrUsername, password) {
  await request('POST', '/auth/login', new URLSearchParams({ login: emailOrUsername, password }))
  return me()
}

// The ledgers that someone can open. Every call answers with { profiles, invitations } as they are afterwards.
// profiles: [{ id, name, owner, revision, members: [{ username, joined }] }], one's own first, which has an empty name. The
// others are joint profiles. The revision goes up with every change of a ledger, whoever makes it.
// invitations: [{ id, name, from }], the joint profiles that wait for an answer
export const profiles = () => request('GET', '/profiles')
export const createProfile = (name) => request('POST', '/profiles', { name })
export const renameProfile = (id, name) => request('PUT', `/profiles/${id}`, { name })
export const deleteProfile = (id) => request('DELETE', `/profiles/${id}`)
export const invite = (id, username) => request('POST', `/profiles/${id}/members`, { username })
export const joinProfile = (id) => request('POST', `/profiles/${id}/join`)
/** Takes someone out of it or an invitation back. With one's own username it is a way to leave, or to say no. */
export const removeMember = (id, username) => request('DELETE', `/profiles/${id}/members/${encodeURIComponent(username)}`)

/** The address of something in a profile, which is given by its id. Without one it is one's own. */
const within = (profile, path) => (profile ? `${path}${path.includes('?') ? '&' : '?'}profile=${profile}` : path)

export const categories = () => request('GET', '/categories')
export const years = (profile) => request('GET', within(profile, '/years'))
export const yearSummary = (profile, year) => request('GET', within(profile, `/years/${year}`))
/** What was there before the first entry. The years tell it as their startingBalance, and count it in their openingBalance. */
export const setOpeningBalance = (profile, amount) => request('PUT', within(profile, '/opening-balance'), { amount })

// The money at each broker: { code, label, connected, hasKey, silent, shares, cash, readAt, months }. shares, cash and readAt are
// null until a token has worked. When it stops working, or while the broker is silent because it does not answer, they are the last
// known ones. With an API key the backend gets each day's token itself, once the day's access has been approved at the broker.
// months: [{ month: "2026-12", shares, cash }], what was there at the end of each month in which it was read, the oldest first.
// Every call answers with the broker as it is afterwards.
export const brokers = () => request('GET', '/brokers')
export const connectBroker = (code, token) => request('PUT', `/brokers/${code}/token`, { token })
export const connectWithKey = (code, key, secret) => request('PUT', `/brokers/${code}/key`, { key, secret })
export const readBroker = (code) => request('POST', `/brokers/${code}/read`)
export const removeBroker = (code) => request('DELETE', `/brokers/${code}`)

// What everyone in a joint profile has invested. Every call answers with { added, ledger } as they are afterwards.
// added: [{ username, since, brokers: [{ code, label, shares, cash, readAt, months }] }], only those who added the money at their
// brokers, which everyone can do for nobody but themselves. since is the month in which they did, such as "2026-12", and the
// months begin with it. ledger: [{ by, year, invested }], what each person put into savings and investments in the joint ledger,
// less what they took out again
export const contributions = (profile) => request('GET', within(profile, '/contributions'))
export const addMyBrokers = (profile) => request('PUT', within(profile, '/contributions/mine'))
export const takeMyBrokersOut = (profile) => request('DELETE', within(profile, '/contributions/mine'))

// How much is invested and kept in an average month: { ledger, added: [{ username, pace }], mine }. ledger is according to the
// ledger itself, added are those who added to a joint profile what it is in their own, and mine is what one could add oneself, or
// has added. In one's own ledger there is no mine. Each of them is { invested: { total, months }, kept: { total, months }, soFar }:
// the total of so many full months, at most the last 12, or of the current one so far if months is 0. Kept is what came in less
// what was spent, whether it was invested or not. soFar is what was invested in the current month already.
export const pace = (profile) => request('GET', within(profile, '/pace'))
export const addMyPace = (profile) => request('PUT', within(profile, '/pace/mine'))
export const takeMyPaceOut = (profile) => request('DELETE', within(profile, '/pace/mine'))

// What comes back every month. It begins as an entry, with { monthly: true, until } among the details of saveEntry, where until
// is the last month such as "2027-06", or null if there is no end. monthly answers with [{ id, description, category, amount,
// dueDay, firstMonth, lastMonth, by, months }]. In months are only those that are paid or have an amount of their own:
// [{ month, amount, expenseId, paidOn }]. The last two are null as long as it is not paid.
export const monthly = (profile) => request('GET', within(profile, '/monthly'))
const inMonth = (profile, id, month, part = '') => within(profile, `/monthly/${id}/${month}${part}`)
export const adjustMonth = (profile, id, month, amount, andLater) => request('PUT', inMonth(profile, id, month), { amount, andLater })
export const payMonth = (profile, id, month, amount) => request('PUT', inMonth(profile, id, month, '/payment'), { amount })
export const takeBackPayment = (profile, id, month) => request('DELETE', inMonth(profile, id, month, '/payment'))
/** From this month on. */
export const stopMonthly = (profile, id, month) => request('DELETE', inMonth(profile, id, month))

// The devices that show what is still to be paid as notifications. reminders answers with { key, devices }: what a browser needs to
// sign up at its push service, and the names of those that are on. A subscription is what the browser makes of the key.
export const reminders = () => request('GET', '/reminders')
export const turnOnReminders = (subscription) => request('PUT', '/reminders/devices', subscription)
export const turnOffReminders = (name) => request('DELETE', `/reminders/devices/${name}`)

// What the investments should be worth at the end of this year and of a later one. Every call answers with
// { targets, pastTargets, targetHistory } as they are afterwards. targets: [{ year, amount }], the nearest first. There is only
// one for a later year, so saving another replaces it. pastTargets: the years that are over, the latest first, as
// [{ year, amount, worth }]. The amount is null for a year without a target, and the worth at its end if only the ledger can
// tell. targetHistory: every change so far, the latest first, as [{ id, changedAt, status, oldYear, oldAmount, newYear,
// newAmount, by }]. The status is 'ADDED', 'CHANGED' or 'REMOVED'.
export const targets = (profile) => request('GET', within(profile, '/targets'))
export const saveTarget = (profile, year, amount) => request('PUT', within(profile, `/targets/${year}`), { amount })
export const savePastTarget = (profile, year, amount, worth) => request('PUT', within(profile, `/targets/past/${year}`), { amount, worth })
export const removeTarget = (profile, year) => request('DELETE', within(profile, `/targets/${year}`))

// The backend keeps income apart from everything else. The rest of the app sees all of it as ledger entries:
// { type, id, description, category, amount, date, by }. The type is 'income', 'expense', 'investment' for money that was
// put into savings or investments, or 'withdrawal' for money that was taken out of there again. It belongs to the person
// with the username in by.
const PATHS = { income: '/income', expense: '/expenses', investment: '/expenses', withdrawal: '/expenses' }
export const DATE_FIELDS = { income: 'receivedOn', expense: 'spentOn', investment: 'spentOn', withdrawal: 'spentOn' }
export const INCOME = 'INCOME' // stands in for a category on income, which has none
export const SAVINGS = 'SAVINGS' // the category of investments and withdrawals
const MOVES = { investment: SAVINGS, withdrawal: 'SAVINGS_OUT' } // the categories by which the backend knows them

function toEntry(type, item) {
  if (type === 'income') return { ...item, type, date: item.receivedOn, category: INCOME }
  const move = Object.keys(MOVES).find((name) => MOVES[name] === item.category)
  return { ...item, type: move ?? 'expense', date: item.spentOn, category: move ? SAVINGS : item.category }
}

/** A year's entries, oldest first. On the same day, income is written before everything else. */
export async function entries(profile, year) {
  const [income, expenses] = await Promise.all([
    request('GET', within(profile, `/income?year=${year}`)),
    request('GET', within(profile, `/expenses?year=${year}`)),
  ])
  return [
    ...income.map((item) => toEntry('income', item)),
    ...expenses.map((item) => toEntry('expense', item)),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** Changes the entry with this id, or adds a new one if there is no id. */
export async function saveEntry(profile, type, id, details) {
  const item = MOVES[type] ? { ...details, category: MOVES[type] } : details
  return toEntry(type, id
    ? await request('PUT', within(profile, `${PATHS[type]}/${id}`), item)
    : await request('POST', within(profile, PATHS[type]), item))
}

export const deleteEntry = (profile, { type, id }) => request('DELETE', within(profile, `${PATHS[type]}/${id}`))
