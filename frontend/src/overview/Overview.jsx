import { motion } from 'motion/react'
import { useMemo } from 'react'
import { climbOf, investedLately, keptSoFar, monthFlows, sumOf, usualMonth } from '../insights.js'
import { timeOf } from '../period.js'
import { awaitedIn, isJoint, peopleOf } from '../profiles.js'
import { DECK } from '../ui/motion.js'
import Climb from './Climb.jsx'
import DayStrip from './DayStrip.jsx'
import AtBrokers, { PutAway } from './Invested.jsx'
import KeptRing from './KeptRing.jsx'
import MonthDial from './MonthDial.jsx'
import Recent from './Recent.jsx'
import SpentGlass from './SpentGlass.jsx'
import Together, { PutAwayTogether } from './Together.jsx'
import WhoSpent from './WhoSpent.jsx'
import './overview.css'

/**
 * A month or a year at a glance: `shown` is the part of the year's data that is on screen, and `flow` what it adds up to. Its
 * children, which are the reminders, come first.
 */
export default function Overview({
  data, shown, flow, labels, isPayment, onMonth, onAdd, onEdit, onDelete, onPay, onAdjust, onAllMonths, onSpending, onLedger, brokers,
  onRefresh, onConnect, together, onShare, profile, isAlone, onPeople, children,
}) {
  const { summary, entries } = shown
  const time = timeOf(summary)
  const joint = isJoint(profile)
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
      <div className={joint ? 'overview joint' : 'overview'}>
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
        {time === 'now'
          ? joint
            ? <Together profile={profile} together={together} brokers={brokers} onRefresh={onRefresh} onConnect={onConnect} onShare={onShare} />
            : brokers.list && (
              <AtBrokers
                brokers={brokers.list}
                areSamples={brokers.areSamples}
                asking={brokers.asking}
                onRefresh={onRefresh}
                onApprove={brokers.askOnReturn}
                onConnect={onConnect}
              />
            )
          : joint
            ? <PutAwayTogether profile={profile} data={data} period={summary} />
            : <PutAway lately={investedLately(data, summary)} />}
        {joint && (
          <WhoSpent
            profile={profile}
            entries={entries}
            people={peopleOf(profile, entries)}
            awaited={awaitedIn(profile)}
            onOpen={(person) => onSpending(null, person)}
            onPeople={onPeople}
          />
        )}
        <Recent
          summary={summary}
          entries={entries}
          monthly={data.monthly}
          labels={labels}
          withNames={!isAlone}
          isPayment={isPayment}
          onCategory={(category) => onSpending(category)}
          onShowSpending={() => onSpending(null)}
          onPay={onPay}
          onAdjust={onAdjust}
          onAllMonths={onAllMonths}
          onEdit={onEdit}
          onDelete={onDelete}
          onAdd={onAdd}
        />
        <DayStrip period={summary} entries={entries} onMonth={onMonth} />
      </div>
    </motion.div>
  )
}
