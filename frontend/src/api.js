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

export async function login(email, password) {
  await request('POST', '/auth/login', new URLSearchParams({ email, password }))
  return me()
}

export const categories = () => request('GET', '/categories')
export const years = () => request('GET', '/years')
export const yearSummary = (year) => request('GET', `/years/${year}`)
export const expenses = (year) => request('GET', `/expenses?year=${year}`)
export const addExpense = (expense) => request('POST', '/expenses', expense)
export const updateExpense = (id, expense) => request('PUT', `/expenses/${id}`, expense)
export const deleteExpense = (id) => request('DELETE', `/expenses/${id}`)
