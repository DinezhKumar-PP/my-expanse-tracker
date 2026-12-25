import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { SAVINGS } from '../api.js'
import { lookOf } from '../categories.js'
import { money, shortDate, shortMoney } from '../format.js'
import { categoryYear } from '../insights.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, DECK, LINE, LINES, SOFT, SPRING } from '../ui/motion.js'
import MonthBars from './MonthBars.jsx'
import Wheel from './Wheel.jsx'
import './spending.css'

const totalsOf = (summary) => Object.fromEntries(summary.categories.map(({ category, total }) => [category, total]))

/** Where the year's money went, by category and by month. What was invested was not spent, so it stands beside the wheel. */
export default function Spending({ data, flow, labels, isThisYear, category, onCategory, onLedger, onAdd }) {
  const { summary, previous, categories, entries } = data
  const now = useMemo(() => totalsOf(summary), [summary])
  const before = useMemo(() => totalsOf(previous), [previous])
  const details = useMemo(() => category && categoryYear(entries, category), [entries, category])
  const isSavings = category === SAVINGS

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
          picked={isSavings ? null : category}
          onPick={onCategory}
        />
        {previous.total > 0 && <p className="wheel-key"><span aria-hidden="true" />How far it reached in {previous.year}</p>}
        <motion.button
          type="button"
          className="wheel-category beside-wheel"
          aria-label={`${labels[SAVINGS]}, ${money(summary.invested)}`}
          aria-pressed={isSavings}
          data-empty={summary.invested === 0 || undefined}
          data-shown={isSavings || undefined}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...BOUNCY, delay: 1 }}
          onClick={() => onCategory(isSavings ? null : SAVINGS)}
        >
          <img src={lookOf(SAVINGS).icon} alt="" draggable={false} />
          <span>{shortMoney(summary.invested)}</span>
          <small>Invested</small>
        </motion.button>
      </Card>

      <Card className="months-card" aria-labelledby="months-heading">
        <div className="card-heading">
          <h2 id="months-heading">{category ? `${labels[category]}, month by month` : 'Month by month'}</h2>
        </div>
        <MonthBars
          year={summary.year}
          months={details ? details.months : summary.months}
          color={category ? lookOf(category).color : undefined}
          nothing={isSavings ? 'Nothing invested' : 'Nothing spent'}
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
              total={isSavings ? summary.invested : now[category] ?? 0}
              before={isSavings ? previous.invested : before[category] ?? 0}
              whole={isSavings ? flow.cameIn : summary.total}
              details={details}
              year={summary.year}
              onBack={() => onCategory(null)}
              onLedger={() => onLedger({ category })}
            />
          ) : (
            <Ranking
              key="all"
              summary={summary}
              previous={previous}
              before={before}
              cameIn={flow.cameIn}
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

/** Each bar is a share of everything that was spent, so it is as long as the percentage next to it. */
function Ranking({ summary, previous, before, cameIn, labels, isThisYear, onCategory, onAdd }) {
  const invested = summary.invested !== 0 && (
    <motion.div className="not-spent" variants={LINE}>
      <h2>Kept, not spent</h2>
      <button type="button" className="ranked" onClick={() => onCategory(SAVINGS)}>
        <img src={lookOf(SAVINGS).icon} alt="" />
        <span className="ranked-name">{labels[SAVINGS]}</span>
        <span className="ranked-total">{money(summary.invested)}</span>
        {summary.invested > 0 && cameIn > 0 && <span className="ranked-note">{shareOf(summary.invested, cameIn)} of what came in</span>}
      </button>
    </motion.div>
  )
  if (summary.count === 0) {
    return (
      <motion.div {...PANEL}>
        <p className="nothing">No expenses in {summary.year} yet.</p>
        <button type="button" className="button wide warm" onClick={onAdd}><Icon name="plus" />Add expense</button>
        {invested}
      </motion.div>
    )
  }
  const hasLines = summary.categories.some(({ category }) => before[category] > 0)
  return (
    <motion.div {...PANEL}>
      <div className="card-heading ranking-heading">
        <h2>Where it went</h2>
        <Comparison summary={summary} isThisYear={isThisYear} />
        {hasLines && <p className="note ranking-key"><span aria-hidden="true" />Share in {previous.year}</p>}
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
                <motion.span initial={{ width: 0 }} animate={{ width: `${(total / summary.total) * 100}%` }} transition={{ ...SOFT, delay: 0.35 }} />
                {before[category] > 0 && (
                  <span
                    className="tube-before"
                    style={{ left: `${(before[category] / previous.total) * 100}%` }}
                    title={`${shareOf(before[category], previous.total)} in ${previous.year}, ${money(before[category])}`}
                  />
                )}
              </span>
            </button>
          </motion.li>
        ))}
      </ol>
      {invested}
    </motion.div>
  )
}

function CategoryDetails({ category, label, total, before, whole, details, year, onBack, onLedger }) {
  const { count, largest, takenOut } = details
  const isSavings = category === SAVINGS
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
          {isSavings && <p className="note">Kept, not spent: it is still your money.</p>}
        </div>
      </motion.div>
      <dl className="facts">
        {(!isSavings || (total > 0 && whole > 0)) && (
          <Fact name={isSavings ? 'Share of what came in' : 'Share of the year'}>{shareOf(total, whole)}</Fact>
        )}
        <Fact name={isSavings ? 'Investments' : 'Expenses'}>{count}</Fact>
        {count > 0 && <Fact name="On average">{money(Math.round((total + takenOut) / count))}</Fact>}
        {largest && <Fact name="Largest">{money(largest.amount)}<small>{largest.description}, {shortDate(largest)}</small></Fact>}
        {takenOut > 0 && <Fact name="Taken out again">{money(takenOut)}</Fact>}
        <Fact name={`All of ${year - 1}`}>{money(before)}</Fact>
      </dl>
      {(count > 0 || takenOut > 0) && (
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
  if (difference === 0) return <p className="note comparison">The same as {period}</p>
  return <p className="note comparison">{money(Math.abs(difference))} {difference > 0 ? 'more' : 'less'} than {period}</p>
}
