import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { lookOf } from '../categories.js'
import { money, shortDate } from '../format.js'
import { categoryYear } from '../insights.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import { DECK, LINE, LINES, SOFT, SPRING } from '../ui/motion.js'
import MonthBars from './MonthBars.jsx'
import Wheel from './Wheel.jsx'
import './spending.css'

const totalsOf = (summary) => Object.fromEntries(summary.categories.map(({ category, total }) => [category, total]))

/** Where the year's money went, by category and by month. */
export default function Spending({ data, labels, isThisYear, category, onCategory, onLedger, onAdd }) {
  const { summary, previous, categories, entries } = data
  const now = useMemo(() => totalsOf(summary), [summary])
  const before = useMemo(() => totalsOf(previous), [previous])
  const details = useMemo(() => category && categoryYear(entries, category), [entries, category])

  return (
    <motion.div className="spending" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <Card className="wheel-card" flat aria-labelledby="wheel-heading">
        <h2 id="wheel-heading" className="visually-hidden">Spending by category</h2>
        <Wheel
          categories={categories}
          labels={labels}
          now={now}
          before={before}
          year={summary.year}
          picked={category}
          onPick={onCategory}
        />
        {previous.total > 0 && <p className="wheel-key"><span aria-hidden="true" />How far it reached in {previous.year}</p>}
      </Card>

      <Card className="months-card" aria-labelledby="months-heading">
        <div className="card-heading">
          <h2 id="months-heading">{category ? `${labels[category]}, month by month` : 'Month by month'}</h2>
        </div>
        <MonthBars
          year={summary.year}
          months={details ? details.months : summary.months}
          color={category ? lookOf(category).color : undefined}
          onMonth={(month) => onLedger({ month, category })}
        />
      </Card>

      <Card className="details-card" flat aria-label="Categories">
        <AnimatePresence mode="wait" initial={false}>
          {category ? (
            <CategoryDetails
              key={category}
              category={category}
              label={labels[category]}
              total={now[category] ?? 0}
              before={before[category] ?? 0}
              details={details}
              summary={summary}
              onBack={() => onCategory(null)}
              onLedger={() => onLedger({ category })}
            />
          ) : (
            <Ranking
              key="all"
              summary={summary}
              previousYear={previous.year}
              before={before}
              labels={labels}
              isThisYear={isThisYear}
              onCategory={onCategory}
              onAdd={onAdd}
            />
          )}
        </AnimatePresence>
      </Card>
    </motion.div>
  )
}

const PANEL = {
  initial: 'hidden',
  animate: 'shown',
  exit: { opacity: 0, x: -30, transition: { duration: 0.15 } },
  variants: LINES,
}

function Ranking({ summary, before, previousYear, labels, isThisYear, onCategory, onAdd }) {
  if (summary.count === 0) {
    return (
      <motion.div {...PANEL}>
        <p className="nothing">No expenses in {summary.year} yet.</p>
        <button type="button" className="button wide warm" onClick={onAdd}><Icon name="plus" />Add expense</button>
      </motion.div>
    )
  }
  const largest = Math.max(...summary.categories.map(({ total }) => total), ...Object.values(before))
  return (
    <motion.div {...PANEL}>
      <div className="card-heading">
        <h2>Where it went</h2>
        <Comparison summary={summary} isThisYear={isThisYear} />
      </div>
      <ol className="ranking">
        {summary.categories.map(({ category, total }) => (
          <motion.li key={category} variants={LINE} layout transition={SPRING}>
            <button type="button" className="ranked" onClick={() => onCategory(category)}>
              <img src={lookOf(category).icon} alt="" />
              <span className="ranked-name">{labels[category]}</span>
              <span className="ranked-share">{shareOf(total, summary.total)}</span>
              <span className="ranked-total">{money(total)}</span>
              <span className="tube" style={{ '--gel': lookOf(category).color }}>
                <motion.span initial={{ width: 0 }} animate={{ width: `${(total / largest) * 100}%` }} transition={{ ...SOFT, delay: 0.35 }} />
                {before[category] > 0 && (
                  <span className="tube-before" style={{ left: `${(before[category] / largest) * 100}%` }} title={`${money(before[category])} in ${previousYear}`} />
                )}
              </span>
            </button>
          </motion.li>
        ))}
      </ol>
    </motion.div>
  )
}

function CategoryDetails({ category, label, total, before, details, summary, onBack, onLedger }) {
  const { count, largest } = details
  return (
    <motion.div {...PANEL}>
      <div className="card-heading">
        <button type="button" className="link back" onClick={onBack}><Icon name="chevron" />All categories</button>
      </div>
      <motion.div className="picked" variants={LINE}>
        <motion.img
          src={lookOf(category).icon}
          alt=""
          initial={{ scale: 0.3, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 11 }}
        />
        <div>
          <h2>{label}</h2>
          <p className="picked-total">{money(total)}</p>
        </div>
      </motion.div>
      <dl className="facts">
        <Fact name="Share of the year">{shareOf(total, summary.total)}</Fact>
        <Fact name="Expenses">{count}</Fact>
        {count > 0 && <Fact name="On average">{money(Math.round(total / count))}</Fact>}
        {largest && <Fact name="Largest">{money(largest.amount)}<small>{largest.description}, {shortDate(largest)}</small></Fact>}
        <Fact name={`All of ${summary.year - 1}`}>{money(before)}</Fact>
      </dl>
      {count > 0 && (
        <motion.button type="button" className="button wide" variants={LINE} onClick={onLedger}>
          Open in the ledger<Icon name="arrow" />
        </motion.button>
      )}
    </motion.div>
  )
}

function Fact({ name, children }) {
  return <motion.div variants={LINE}><dt>{name}</dt><dd>{children}</dd></motion.div>
}

function shareOf(part, whole) {
  if (!part || !whole) return '0%'
  const percent = Math.round((part / whole) * 100)
  return percent < 1 ? 'Under 1%' : `${percent}%`
}

/** The backend compares an unfinished year with the same part of the year before. */
function Comparison({ summary, isThisYear }) {
  if (summary.previousTotal === 0) return null
  const period = isThisYear ? `at this point in ${summary.year - 1}` : `in ${summary.year - 1}`
  const difference = summary.total - summary.previousTotal
  if (difference === 0) return <p className="note">The same as {period}</p>
  return <p className="note">{money(Math.abs(difference))} {difference > 0 ? 'more' : 'less'} than {period}</p>
}
