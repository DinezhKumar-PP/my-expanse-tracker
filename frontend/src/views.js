import { useSyncExternalStore } from 'react'

export const VIEWS = [
  { id: 'overview', name: 'Overview' },
  { id: 'spending', name: 'Spending' },
  { id: 'ledger', name: 'Ledger' },
  { id: 'past', name: 'Past data' },
  { id: 'targets', name: 'Portfolio target', shortName: 'Target' }, // the short one is for the bar on a phone
]

/** Some views have nothing to do with the year or the month that is chosen for the others. */
export const hasPeriod = (view) => view !== 'past' && view !== 'targets'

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
