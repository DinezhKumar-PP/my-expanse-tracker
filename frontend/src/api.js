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

export async function login(email, password) {
  await request('POST', '/auth/login', new URLSearchParams({ email, password }))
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

// The backend keeps expenses and income apart. The rest of the app sees both as ledger entries:
// { type: 'expense' or 'income', id, description, category, amount, date }.
const PATHS = { expense: '/expenses', income: '/income' }
export const DATE_FIELDS = { expense: 'spentOn', income: 'receivedOn' }
export const INCOME = 'INCOME' // stands in for a category on income, which has none

function toEntry(type, item) {
  return { ...item, type, date: item[DATE_FIELDS[type]], category: type === 'income' ? INCOME : item.category }
}

/** A year's entries, oldest first. On the same day, money that came in is written before money spent. */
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
  return toEntry(type, id
    ? await request('PUT', `${PATHS[type]}/${id}`, details)
    : await request('POST', PATHS[type], details))
}

export const deleteEntry = ({ type, id }) => request('DELETE', `${PATHS[type]}/${id}`)
