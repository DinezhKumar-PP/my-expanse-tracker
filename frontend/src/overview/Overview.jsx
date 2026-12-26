import { motion } from 'motion/react'
import { useMemo } from 'react'
import { climbOf, investedLately, keptSoFar, monthFlows, sumOf, usualMonth } from '../insights.js'
import { timeOf } from '../period.js'
import { DECK } from '../ui/motion.js'
import Climb from './Climb.jsx'
import DayStrip from './DayStrip.jsx'
import AtBrokers, { PutAway } from './Invested.jsx'
import KeptRing from './KeptRing.jsx'
import MonthDial from './MonthDial.jsx'
import Recent from './Recent.jsx'
import SpentGlass from './SpentGlass.jsx'
import './overview.css'

/** A month or a year at a glance: `shown` is the part of the year's data that is on screen, and `flow` what it adds up to. */
export default function Overview({ data, shown, flow, labels, onMonth, onAdd, onEdit, onSpending, onLedger, brokers, onConnect }) {
  const { summary, entries } = shown
  const time = timeOf(summary)
  const year = useMemo(() => {
    const months = monthFlows(data.entries)
    return { usual: usualMonth(months), hasIncome: data.summary.openingBalance > 0 || months.some(({ cameIn }) => cameIn > 0) }
  }, [data])
  const climb = useMemo(() => {
    const sofar = keptSoFar(entries, sumOf([summary.openingBalance, summary.openingInvested]))
    return climbOf({ ...sofar, finished: time === 'past' })
  }, [entries, summary, time])

  return (
    <motion.div className="overview" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <KeptRing flow={flow} onAdd={() => onAdd('income')} />
      <SpentGlass period={summary} flow={flow} usual={year.usual} onAdd={() => onAdd('expense')} />
      <MonthDial period={summary} flow={flow} hasIncome={year.hasIncome} onMonth={onMonth} />
      <Climb
        climb={climb}
        period={summary}
        finished={time === 'past'}
        withInvestments={summary.openingInvested + summary.invested !== 0}
        onOpenLedger={() => onLedger({})}
      />
      {time !== 'now' && <PutAway lately={investedLately(data, summary)} />}
      {time === 'now' && brokers.list && (
        <AtBrokers
          brokers={brokers.list}
          areSamples={brokers.areSamples}
          asking={brokers.asking}
          silent={brokers.silent}
          onRefresh={() => brokers.ask()}
          onConnect={onConnect}
        />
      )}
      <Recent
        summary={summary}
        entries={entries}
        labels={labels}
        onCategory={onSpending}
        onShowSpending={() => onSpending(null)}
        onEdit={onEdit}
        onAdd={() => onAdd('expense')}
      />
      <DayStrip period={summary} entries={entries} onMonth={onMonth} />
    </motion.div>
  )
}
