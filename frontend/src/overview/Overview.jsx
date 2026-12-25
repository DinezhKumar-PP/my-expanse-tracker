import { motion } from 'motion/react'
import { useMemo } from 'react'
import { climbOf, keptSoFar, monthFlows, mostRepeated } from '../insights.js'
import { DECK } from '../ui/motion.js'
import Again from './Again.jsx'
import Climb from './Climb.jsx'
import Invested from './Invested.jsx'
import KeptRing from './KeptRing.jsx'
import MonthDial from './MonthDial.jsx'
import MonthGlass from './MonthGlass.jsx'
import Recent from './Recent.jsx'
import YearStrip from './YearStrip.jsx'
import './overview.css'

/** The year at a glance. */
export default function Overview({ data, flow, labels, month, isThisYear, onMonth, onAdd, onEdit, onRepeat, onSpending, onLedger, brokers, onConnect }) {
  const { summary, entries } = data
  const months = useMemo(() => monthFlows(entries, summary.openingBalance), [entries, summary])
  const habit = useMemo(() => mostRepeated(entries), [entries])
  const climb = useMemo(() => {
    const sofar = keptSoFar(entries, summary.openingBalance + summary.openingInvested)
    return climbOf({ ...sofar, finished: !isThisYear })
  }, [entries, summary, isThisYear])

  return (
    <motion.div className="overview" variants={DECK} initial="hidden" animate="shown" exit="gone">
      <KeptRing flow={flow} onAdd={() => onAdd('income')} />
      <MonthGlass months={months} month={month} onAdd={() => onAdd('expense')} />
      <MonthDial months={months} month={month} onMonth={onMonth} />
      <Again
        habit={habit}
        isThisYear={isThisYear}
        onRepeat={onRepeat}
        onShow={(entry) => onLedger({ search: entry.description })}
        onAdd={() => onAdd('expense')}
      />
      <Climb
        climb={climb}
        year={summary.year}
        finished={!isThisYear}
        withInvestments={summary.openingInvested + summary.invested !== 0}
        onOpenLedger={() => onLedger({})}
      />
      {brokers.list && (
        <Invested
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
      <YearStrip year={summary.year} entries={entries} month={month} onMonth={onMonth} />
    </motion.div>
  )
}
