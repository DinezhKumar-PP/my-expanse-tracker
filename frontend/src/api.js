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

export const categories = () => request('GET', '/categories')
export const years = () => request('GET', '/years')
export const yearSummary = (year) => request('GET', `/years/${year}`)

// The money at each broker: { code, label, connected, shares, cash, readAt }. The last three are null until a token
// has worked, and stay as they were when it stops working. Every call answers with the broker as it is afterwards.
export const brokers = () => request('GET', '/brokers')
export const connectBroker = (code, token) => request('PUT', `/brokers/${code}/token`, { token })
export const readBroker = (code) => request('POST', `/brokers/${code}/read`)
export const removeBroker = (code) => request('DELETE', `/brokers/${code}`)

// What the investments should be worth at the end of this year and of a later one. Every call answers with
// { targets, targetHistory } as they are afterwards. targets: [{ year, amount }], the nearest first. There is only one for a
// later year, so saving another replaces it. targetHistory: every change so far, the latest first, as
// [{ id, changedAt, status, oldYear, oldAmount, newYear, newAmount }]. The status is 'ADDED', 'CHANGED' or 'REMOVED'.
export const targets = () => request('GET', '/targets')
export const saveTarget = (year, amount) => request('PUT', `/targets/${year}`, { amount })
export const removeTarget = (year) => request('DELETE', `/targets/${year}`)

// The backend keeps income apart from everything else. The rest of the app sees all of it as ledger entries:
// { type, id, description, category, amount, date }. The type is 'income', 'expense', 'investment' for money that was
// put into savings or investments, or 'withdrawal' for money that was taken out of there again.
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
export async function entries(year) {
  const [income, expenses] = await Promise.all([
    request('GET', `/income?year=${year}`),
    request('GET', `/expenses?year=${year}`),
  ])
  return [
    ...income.map((item) => toEntry('income', item)),
    ...expenses.map((item) => toEntry('expense', item)),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** Changes the entry with this id, or adds a new one if there is no id. */
export async function saveEntry(type, id, details) {
  const item = MOVES[type] ? { ...details, category: MOVES[type] } : details
  return toEntry(type, id
    ? await request('PUT', `${PATHS[type]}/${id}`, item)
    : await request('POST', PATHS[type], item))
}

export const deleteEntry = ({ type, id }) => request('DELETE', `${PATHS[type]}/${id}`)
