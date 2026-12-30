import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { SAVINGS } from '../api.js'
import { lookOf } from '../categories.js'
import { money, shortDate, shortMoney } from '../format.js'
import { categoryOf } from '../insights.js'
import { comingIn, nameOfOpen } from '../monthly.js'
import { fullNameOf, nameOf, shortNameOf, timeOf } from '../period.js'
import Card from '../ui/Card.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, CARD, DECK, LINE, LINES, SOFT, SPRING } from '../ui/motion.js'
import Pills from '../ui/Pills.jsx'
import Expected from './Expected.jsx'
import MonthBars from './MonthBars.jsx'
import RunningTotal from './RunningTotal.jsx'
import Wheel from './Wheel.jsx'
import './spending.css'

const totalsOf = (summary) => Object.fromEntries(summary.categories.map(({ category, total }) => [category, total]))

/**
 * Where the money of a month or a year went, by category and over time. What was invested was not spent, so it stands beside
 * the wheel. What is still to come of the monthly expenses was not spent either, so it has a card of its own. In a joint profile
 * this is a report on everyone in it together or, with a person, on what is theirs.
 */
export default function Spending({
  categories, shown, flow, monthly, labels, category, onCategory, people, person, onPerson, onMonth, onLedger, onAdd,
}) {
  const { summary, previous, entries } = shown
  const now = useMemo(() => totalsOf(summary), [summary])
  const before = useMemo(() => totalsOf(previous), [previous])
  const details = useMemo(() => category && categoryOf(entries, category), [entries, category])
  const coming = useMemo(() => comingIn(monthly, summary), [monthly, summary])
  const comingOfIt = useMemo(() => comingIn(monthly.filter((item) => item.category === category), summary), [monthly, category, summary])
  const isSavings = category === SAVINGS
  const nothing = isSavings ? 'Nothing invested' : 'Nothing spent'
  const color = category ? lookOf(category).color : undefined
  const isShared = people.length > 1

  return (
    <motion.div className={isShared ? 'spending shared' : 'spending'} variants={DECK} initial="hidden" animate="shown" exit="gone">
      {isShared && (
        <motion.div className="spenders" variants={CARD}>
          <Pills
            label="Report on"
            options={[{ value: null, label: 'Everyone' }, ...people.map((name) => ({ value: name, label: name }))]}
            value={person}
            onChoose={onPerson}
          />
        </motion.div>
      )}
      <Card className="wheel-card" flat aria-labelledby="wheel-heading">
        <h2 id="wheel-heading" className="visually-hidden">Spending by category</h2>
        <Wheel
          categories={categories}
          labels={labels}
          now={now}
          before={before}
          period={summary}
          picked={isSavings ? null : category}
          onPick={onCategory}
        />
        {previous.total > 0 && (
          <p className="wheel-key">
            <i aria-hidden="true" />
            <span>How far it reached in <span className="long">{nameOf(previous)}</span><span className="short">{shortNameOf(previous)}</span></span>
          </p>
        )}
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

      <div className="wheel-side">
        <Expected coming={coming} period={summary} spent={summary.total} />
        <Card className="months-card" aria-labelledby="months-heading">
          {summary.month ? (
            <DayByDay shown={shown} category={category} label={labels[category]} color={color} nothing={nothing} />
          ) : (
            <>
              <h2 id="months-heading">{category ? `${labels[category]}, month by month` : 'Month by month'}</h2>
              <MonthBars year={summary.year} months={details ? details.months : summary.months} color={color} nothing={nothing} onMonth={onMonth} />
            </>
          )}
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
                coming={comingOfIt}
                period={summary}
                previous={previous}
                onBack={() => onCategory(null)}
                onLedger={() => onLedger({ category, by: person })}
              />
            ) : (
              <Ranking
                key="all"
                summary={summary}
                previous={previous}
                before={before}
                cameIn={flow.cameIn}
                labels={labels}
                onCategory={onCategory}
                onAdd={onAdd}
              />
            )}
          </AnimatePresence>
        </Card>
      </div>
    </motion.div>
  )
}

/** How a month's spending, or one category of it, added up day by day. The month before is there to compare it with. */
function DayByDay({ shown: { summary, previous, entries }, category, label, color, nothing }) {
  const pick = (list) => (category ? categoryOf(list, category).entries : list.filter(({ type }) => type === 'expense'))
  const before = pick(previous.entries)
  return (
    <>
      <div className="card-heading">
        <h2 id="months-heading">{category ? `${label}, adding up day by day` : 'Adding up, day by day'}</h2>
        {before.length > 0 && <p className="note dots-key"><i aria-hidden="true" />{nameOf(previous)}</p>}
      </div>
      <RunningTotal
        key={`${summary.year}-${summary.month}-${category}`}
        period={summary}
        entries={pick(entries)}
        previous={{ ...previous, entries: before }}
        color={color}
        nothing={nothing}
      />
    </>
  )
}

const PANEL = {
  initial: 'hidden',
  animate: 'shown',
  exit: { opacity: 0, x: -30, transition: { duration: 0.15 } },
  variants: LINES,
}

/** Each bar is a share of everything that was spent, so it is as long as the percentage next to it. */
function Ranking({ summary, previous, before, cameIn, labels, onCategory, onAdd }) {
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
        <p className="nothing">No expenses in {fullNameOf(summary)}{timeOf(summary) !== 'past' && ' yet'}.</p>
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
        <Comparison summary={summary} name={nameOf(previous)} />
        {hasLines && <p className="note ranking-key"><span aria-hidden="true" />Share in {nameOf(previous)}</p>}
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
                    title={`${shareOf(before[category], previous.total)} in ${nameOf(previous)}, ${money(before[category])}`}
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

function CategoryDetails({ category, label, total, before, whole, details, coming, period, previous, onBack, onLedger }) {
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
          <Fact name={isSavings ? 'Share of what came in' : `Share of the ${period.month ? 'month' : 'year'}`}>{shareOf(total, whole)}</Fact>
        )}
        <Fact name={isSavings ? 'Investments' : 'Expenses'}>{count}</Fact>
        {count > 0 && <Fact name="On average">{money(Math.round((total + takenOut) / count))}</Fact>}
        {largest && <Fact name="Largest">{money(largest.amount)}<small>{largest.description && `${largest.description}, `}{shortDate(largest)}</small></Fact>}
        {takenOut > 0 && <Fact name="Taken out again">{money(takenOut)}</Fact>}
        {coming.open > 0 && <Fact name={nameOfOpen(coming, period)}>{money(coming.open)}</Fact>}
        <Fact name={`All of ${nameOf(previous)}`}>{money(before)}</Fact>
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

/** A month or a year that still goes on is compared with the same part of the one before. */
function Comparison({ summary, name }) {
  if (summary.previousTotal === 0) return null
  const period = timeOf(summary) === 'now' ? `at this point in ${name}` : `in ${name}`
  const difference = summary.total - summary.previousTotal
  if (difference === 0) return <p className="note comparison">The same as {period}</p>
  return <p className="note comparison">{money(Math.abs(difference))} {difference > 0 ? 'more' : 'less'} than {period}</p>
}
