import { motion } from 'motion/react'
import { money } from '../format.js'
import { BrokerVials, Details } from '../overview/Invested.jsx'
import { LiquidRing } from '../overview/KeptRing.jsx'
import { AddMine, Places, RefreshMine, Whose, Words } from '../overview/Together.jsx'
import { Parts } from '../overview/Vials.jsx'
import { daysOf } from '../period.js'
import { arrivalInWords, now, percentInWords, percentOf, progressOf, timeLeft } from '../targets.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, DECK } from '../ui/motion.js'
import History from './History.jsx'
import PastYears from './PastYears.jsx'
import Verdict from './Verdict.jsx'
import './portfolio.css'

/**
 * What the investments should be worth at the end of this year and of a later one, how far they have come, and what became of
 * the targets of past years. In a joint profile it is what everyone has together.
 */
export default function Portfolio({
  targets, past, history, portfolio, brokers, onRefresh, onConnect, onShare, profile, isAlone, onSet, onPast, onDeletePast,
}) {
  const today = now()
  const current = targets.find(({ year }) => year === today.year)
  const later = targets.find(({ year }) => year > today.year)
  return (
    <motion.div className="portfolio" variants={DECK} initial="hidden" animate="shown" exit="gone">
      {portfolio.together
        ? <WorthTogether {...{ profile, together: portfolio.together, brokers, onRefresh, onConnect, onShare }} />
        : <Worth portfolio={portfolio} brokers={brokers} onConnect={onConnect} />}
      {current
        ? <Target name="This year" target={current} portfolio={portfolio} today={today} onSet={() => onSet({ target: current })} />
        : (
          <NoTarget name="This year" title={today.year} onSet={() => onSet({ target: null })}>
            What should your investments be worth at the end of {today.year}?
          </NoTarget>
        )}
      {later
        ? <Target name="Future year" target={later} portfolio={portfolio} today={today} onSet={() => onSet({ target: later, isLater: true })} />
        : (
          <NoTarget name="Future year" title="And later?" onSet={() => onSet({ target: null, isLater: true })}>
            Pick a year further ahead, and what your investments should be worth by then.
          </NoTarget>
        )}
      <p className="note portfolio-note">Gains and losses to come are not counted, because nobody knows them.</p>
      <PastYears years={past} onAdd={() => onPast(null)} onEdit={onPast} onDelete={onDeletePast} />
      <History history={history} portfolio={portfolio} past={past} today={today} withNames={!isAlone} />
    </motion.div>
  )
}

/** What both targets are measured by. */
function Worth({ portfolio: { worth, read }, brokers, onConnect }) {
  return (
    <Card className="worth" aria-labelledby="worth-heading">
      <div>
        <h2 id="worth-heading">Your portfolio today</h2>
        <p className="worth-total"><Counter value={Math.round(worth)} /></p>
        <p className="note">
          {read.length === 0 && 'What you put into savings and investments, from your ledger. Connect a broker to count what it is worth.'}
          {read.length > 0 && brokers.areSamples && 'Sample amounts. To see yours, create an account.'}
          {read.length > 0 && !brokers.areSamples && (
            <Details read={read} onApprove={brokers.askOnReturn} onConnect={onConnect} />
          )}
        </p>
      </div>
      {read.length > 0
        ? <BrokerVials brokers={brokers.list} asking={brokers.asking} onConnect={onConnect} />
        : <button type="button" className="button" onClick={onConnect}><Icon name="plus" />Connect a broker</button>}
    </Card>
  )
}

/** The same in a joint profile, with a colour for everyone who has a part in it. */
function WorthTogether(props) {
  return (
    <Card className="worth" aria-labelledby="worth-heading">
      <div>
        <div className="card-heading">
          <h2 id="worth-heading">Your portfolio together</h2>
          <RefreshMine {...props} />
        </div>
        <p className="worth-total"><Counter value={Math.round(props.together.total)} /></p>
        <Whose {...props} />
        <Words {...props} />
        <AddMine {...props} />
      </div>
      <Places {...props} />
    </Card>
  )
}

function Target({ name, target, portfolio: { worth, together, pace }, today, onSet }) {
  const { year, amount } = target
  const progress = progressOf(target, worth, pace, today)
  const { share, toGo, months, perMonth, expected, verdict } = progress
  const reached = toGo === 0
  const { all, begun } = daysOf({ year: today.year })
  const id = `target-${year}`
  const parts = together?.people.filter(({ total }) => total > 0).map(({ name, color, total }) => ({ name, color, amount: total }))
  return (
    <Card className="target" aria-labelledby={id}>
      <div className="target-parts">
        <TargetRing share={share} expected={reached ? 0 : expected / amount} parts={parts} />
        <div className="target-title">
          <p className="note">{name}</p>
          <h2 id={id}>{year}</h2>
          <Verdict>{verdict}</Verdict>
        </div>
        <div className="target-amount">
          <p><Counter value={Math.round(worth)} /> <span>of {money(amount)}</span></p>
          {parts?.length > 0 && <Parts parts={parts} />}
        </div>
        <dl className="stats">
          <Fact name={reached ? 'Above the target' : 'Still to go'}><Counter value={reached ? Math.floor(worth - amount) : Math.ceil(toGo)} /></Fact>
          <Fact name="Time left">{timeLeft(year, today, all - begun)}</Fact>
          {!reached && <Fact name={months === 1 ? 'Needed this month' : 'Needed a month'}><Counter value={Math.ceil(perMonth)} /></Fact>}
          {!reached && <Fact name="Your pace a month"><Counter value={Math.round(pace.usual)} format={signed} /></Fact>}
        </dl>
        <p className="target-outlook"><Outlook amount={amount} progress={progress} pace={pace} today={today} isJoint={together !== undefined} /></p>
        <button type="button" className="button wide" onClick={onSet}><Icon name="pencil" />Change target</button>
      </div>
    </Card>
  )
}

const Fact = ({ name, children }) => <div><dt>{name}</dt><dd>{children}</dd></div>

/** Where the usual pace leads. It is that of the ledger, and in a joint profile not everybody may write down there what they invest. */
function Outlook({ amount, progress: { toGo, expected, arrival }, pace, today, isJoint }) {
  if (toGo === 0) return 'You are there. Time for a higher target?'
  if (arrival) return <>At your pace you get there <strong>{arrivalInWords(arrival, today)}</strong>.</>
  if (pace.usual > 0) return <>At your pace it will be <strong>{money(Math.round(expected))}</strong> by then, {money(Math.ceil(amount - expected))} short.</>
  if (pace.isUnknown) return null
  if (pace.usual < 0) return 'Lately more was taken out of your investments than put in.'
  return isJoint
    ? 'No savings or investments were written down in this ledger lately, so there is no pace to go by.'
    : 'Nothing was put into your investments lately, so you get no closer.'
}

function NoTarget({ name, title, onSet, children }) {
  const id = `no-target-${title}`
  return (
    <Card className="target" aria-labelledby={id}>
      <div className="target-parts empty">
        <LiquidRing fill={0} green={1}><Icon name="targets" /></LiquidRing>
        <div className="target-title">
          <p className="note">{name}</p>
          <h2 id={id}>{title}</h2>
        </div>
        <p className="target-outlook">{children}</p>
        <button type="button" className="button wide warm" onClick={onSet}><Icon name="plus" />Set target</button>
      </div>
    </Card>
  )
}

const RADIUS = 75.5 // of the ring, in a drawing that is 200 wide
const STEP = 1 / 40 // of the way round, from one light to the next
const END = 0.96 // the last place before the liquid's round beginning

/** The way to a target, once round. Lights go on ahead to where the usual pace leads. parts: who has how much, or undefined. */
function TargetRing({ share, expected, parts }) {
  const percent = percentOf(share)
  const last = Math.min(expected, END)
  const lights = []
  for (let at = share + STEP * 1.4; at < last - STEP / 2; at += STEP) lights.push(at)
  if (last > share + STEP) lights.push(last)
  return (
    <LiquidRing fill={Math.min(1, share)} green={1} parts={parts}>
      <svg className="target-lights" viewBox="-100 -100 200 200" aria-hidden="true">
        {lights.map((at, index) => {
          const isLast = index === lights.length - 1
          const place = { cx: RADIUS * Math.sin(at * 2 * Math.PI), cy: -RADIUS * Math.cos(at * 2 * Math.PI) }
          return (
            <g key={index}>
              {isLast && <circle className="target-pulse" {...place} r="6" />}
              <motion.circle
                {...place}
                r={isLast ? 5 : 2.4}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ ...BOUNCY, delay: 1 + index * 0.05 }}
              />
            </g>
          )
        })}
      </svg>
      <p className="kept-share" style={{ '--signs': percentInWords(percent).length }}><Counter value={percent} format={percentInWords} /></p>
    </LiquidRing>
  )
}

const signed = (amount) => (amount < 0 ? `-${money(-amount)}` : money(amount))
