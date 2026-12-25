import { money } from './format.js'

/** Where the year's money went, largest first. */
export default function CategoryBars({ summary, labels, selected, onSelect }) {
  const largest = summary.categories[0].total
  const picked = summary.categories.some(({ category }) => category === selected)
  return (
    <section aria-labelledby="categories-heading">
      <div className="section-heading">
        <h2 id="categories-heading">Where it went</h2>
      </div>
      <ul className={picked ? 'categories filtered' : 'categories'}>
        {summary.categories.map(({ category, total, count }) => {
          const share = (total / summary.total) * 100
          const details = `${share < 1 ? 'Under 1' : Math.round(share)}% of ${summary.year}, ${count} ${count === 1 ? 'expense' : 'expenses'}`
          return (
            <li key={category}>
              <button
                type="button"
                className="category"
                aria-label={`${labels[category]}, ${money(total)}, ${details}`}
                aria-pressed={selected === category}
                onClick={() => onSelect(selected === category ? null : category)}
              >
                <span>{labels[category]}</span>
                <span className="category-bar" style={{ width: `${(total / largest) * 100}%` }} />
                <span className="category-total">{money(total)}</span>
                <span className="tooltip">{details}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
