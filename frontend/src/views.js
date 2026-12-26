import { useSyncExternalStore } from 'react'

export const VIEWS = [
  { id: 'overview', name: 'Overview' },
  { id: 'spending', name: 'Spending' },
  { id: 'ledger', name: 'Ledger' },
  { id: 'past', name: 'Past data' },
]

function subscribe(onChange) {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

/** The view is in the address (#ledger), so the browser's Back button and reloading keep working. */
export function useView() {
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1))
  return VIEWS.some(({ id }) => id === hash) ? hash : VIEWS[0].id
}

export function openView(id) {
  location.hash = id
}
