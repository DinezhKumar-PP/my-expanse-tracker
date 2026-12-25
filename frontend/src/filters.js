import { monthOf } from './format.js'

export const NO_FILTERS = { month: null, category: null, search: '' }

export function isFiltering({ month, category, search }) {
  return Boolean(month || category || search.trim())
}

export function applyFilters(expenses, { month, category, search }) {
  const text = search.trim().toLowerCase()
  return expenses.filter((expense) =>
    (!month || monthOf(expense) === month)
    && (!category || expense.category === category)
    && expense.description.toLowerCase().includes(text))
}
