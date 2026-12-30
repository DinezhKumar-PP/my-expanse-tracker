import { motion } from 'motion/react'
import { useMemo } from 'react'
import { isInUse } from '../brokers.js'
import { climbOf, investedLately, keptSoFar, monthFlows, sumOf, usualMonth } from '../insights.js'
import { timeOf } from '../period.js'
import { awaitedIn, isJoint, peopleOf } from '../profiles.js'
import { DECK } from '../ui/motion.js'
import Climb from './Climb.jsx'
import DayStrip from './DayStrip.jsx'
import AtBrokers, { MyBrokers, PutAway } from './Invested.jsx'
import KeptRing from './KeptRing.jsx'
import MonthDial from './MonthDial.jsx'
import Recent from './Recent.jsx'
import SpentGlass from './SpentGlass.jsx'
import WhoSpent from './WhoSpent.jsx'
import './overview.css'

/**
 * A month or a year at a glance: `shown` is the part of the year's data that is on screen, and `flow` what it adds up to. Its
 * children, which are the reminders, come first.
 */
export default function Overview({
  data, shown, flow, labels, isPayment, onMonth, onAdd, onEdit, onDelete, onSpending, onLedger, brokers, onConnect, profile, isAlone,
  onPeople, children,
}) {
  const { summary, entries } = shown
  const time = timeOf(summary)
  const joint = isJoint(profile)
  const atBrokers = {
    brokers: brokers.list,
    areSamples: brokers.areSamples,
    asking: brokers.asking,
    onRefresh: () => brokers.ask(),
    onApprove: brokers.askOnReturn,
    onConnect,
  }
  const year = useMemo(() => {
    const months = monthFlows(data.entries)
    return { usual: usualMonth(months), hasIncome: data.summary.openingBalance > 0 || months.some(({ cameIn }) => cameIn > 0) }
  }, [data])
  const climb = useMemo(() => {
    const sofar = keptSoFar(entries, sumOf([summary.openingBalance, summary.openingInvested]))
    return climbOf({ ...sofar, finished: time === 'past' })
  }, [entries, summary, time])

  return (
    <motion.div className="overview-view" variants={DECK} initial="hidden" animate="shown" exit="gone">
      {children}
      <div className="overview">
        <KeptRing flow={flow} onAdd={onAdd} />
        <SpentGlass period={summary} flow={flow} usual={year.usual} onAdd={onAdd} />
        <MonthDial period={summary} flow={flow} hasIncome={year.hasIncome} onMonth={onMonth} />
        <Climb
          climb={climb}
          period={summary}
          finished={time === 'past'}
          withInvestments={summary.openingInvested + summary.invested !== 0}
          onOpenLedger={() => onLedger({})}
        />
        {joint && (
          <WhoSpent
            entries={entries}
            people={peopleOf(profile, entries)}
            awaited={awaitedIn(profile)}
            onOpen={(person) => onSpending(null, person)}
            onPeople={onPeople}
          />
        )}
        {joint && brokers.list?.some(isInUse) && <MyBrokers {...atBrokers} />}
        {!joint && time !== 'now' && <PutAway lately={investedLately(data, summary)} />}
        {!joint && time === 'now' && brokers.list && <AtBrokers {...atBrokers} />}
        <Recent
          summary={summary}
          entries={entries}
          labels={labels}
          withNames={!isAlone}
          isPayment={isPayment}
          onCategory={(category) => onSpending(category)}
          onShowSpending={() => onSpending(null)}
          onEdit={onEdit}
          onDelete={onDelete}
          onAdd={onAdd}
        />
        <DayStrip period={summary} entries={entries} onMonth={onMonth} />
      </div>
    </motion.div>
  )
}
