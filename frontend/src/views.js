import { useSyncExternalStore } from 'react'

/** The views in the bar. The past data is not among them: it is in the account menu. */
export const VIEWS = [
  { id: 'overview', name: 'Overview' },
  { id: 'spending', name: 'Spending' },
  { id: 'ledger', name: 'Ledger' },
  { id: 'targets', name: 'Portfolio target', shortName: 'Target' }, // the short one is for small screens
]
const IDS = [...VIEWS.map(({ id }) => id), 'past']

/** Some views have nothing to do with the year or the month that is chosen for the others. */
export const hasPeriod = (view) => view !== 'past' && view !== 'targets'

/** Whether an address leads to one of the views, which are only there after a login. */
export const isView = (id) => IDS.includes(id)

function subscribe(onChange) {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

/** What stands behind the # in the address. */
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash.slice(1))

/** The view is in the address (#ledger), so the browser's Back button and reloading keep working. */
export function useView() {
  const hash = useHash()
  return isView(hash) ? hash : IDS[0]
}

export function openView(id) {
  location.hash = id
}
