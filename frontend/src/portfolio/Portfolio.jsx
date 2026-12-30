import { motion } from 'motion/react'
import { useState } from 'react'
import { money, signed } from '../format.js'
import { BrokerVials, Details } from '../overview/Invested.jsx'
import { LiquidRing } from '../overview/KeptRing.jsx'
import { AddMine, Places, RefreshMine, Whose, Words } from '../overview/Together.jsx'
import { Parts } from '../overview/Vials.jsx'
import { daysOf } from '../period.js'
import { whoSees } from '../profiles.js'
import { now, paceOf, percentInWords, percentOf, progressOf, timeLeft, USUALLY_AHEAD, waysUntil } from '../targets.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, DECK } from '../ui/motion.js'
import Estimate, { EstimateFor } from './Estimate.jsx'
import History from './History.jsx'
import PastYears from './PastYears.jsx'
import Verdict from './Verdict.jsx'
import './portfolio.css'

/**
 * What the investments should be worth at the end of this year and of a later one, how far they have come, when they are likely to
 * get there, and what became of the targets of past years. In a joint profile it is what everyone has together.
 * paces: what the backend knows of an average month, as api.js describes it
 */
export default function Portfolio({
  targets, past, history, portfolio, paces, brokers, onRefresh, onConnect, onShare, onSharePace, profile, isAlone, onSet, onPast,
  onDeletePast,
}) {
  const today = now()
  const current = targets.find(({ year }) => year === today.year)
  const later = targets.find(({ year }) => year > today.year)
  const me = portfolio.together?.people.find(({ isMe }) => isMe)?.name
  const own = paces.mine && {
    ...paceOf({ ledger: paces.mine, added: [] }),
    name: me,
    isIn: paces.added.some(({ username }) => username === me),
    onShare: onSharePace,
  }
  const isAdvised = own && !own.isIn && !brokers.areSamples && (own.invested.usual > 0 || own.kept.usual > 0)
  const { pace } = portfolio
  let note = basisOf(portfolio, paces.added.map(({ username }) => (username === me ? 'you' : username)))
  if (pace.invested.usual <= 0 && pace.kept.usual <= 0) {
    note = isAdvised
      ? 'Add your averages above, and what you invest and keep yourself counts, too.'
      : 'This changes as soon as something is invested, or left over at the end of a month.'
  }
  return (
    <motion.div className="portfolio" variants={DECK} initial="hidden" animate="shown" exit="gone">
      {portfolio.together
        ? <WorthTogether {...{ profile, together: portfolio.together, own, brokers, onRefresh, onConnect, onShare }} />
        : <Worth portfolio={portfolio} brokers={brokers} onConnect={onConnect} />}
      {current
        ? <Target name="This year" target={current} {...{ portfolio, today, note }} onSet={() => onSet({ target: current })} />
        : (
          <NoTarget name="This year" title={today.year} year={today.year} {...{ portfolio, today, note }} onSet={() => onSet({ target: null })}>
            What should your investments be worth at the end of {today.year}?
          </NoTarget>
        )}
      {later
        ? <Target name="Future year" target={later} {...{ portfolio, today, note }} onSet={() => onSet({ target: later, isLater: true })} />
        : (
          <NoTarget
            name="Future year"
            title="And later?"
            year={today.year + USUALLY_AHEAD}
            {...{ portfolio, today, note }}
            onSet={() => onSet({ target: null, isLater: true })}
          >
            Pick a year further ahead, and what your investments should be worth by then.
          </NoTarget>
        )}
      <p className="note portfolio-note">Gains and losses to come are not counted, because nobody knows them.</p>
      <PastYears years={past} onAdd={() => onPast(null)} onEdit={onPast} onDelete={onDeletePast} />
      <History history={history} portfolio={portfolio} past={past} today={today} withNames={!isAlone} />
    </motion.div>
  )
}

/** Where the averages come from. added: whose own ledgers count besides the joint one */
function basisOf({ pace: { invested, kept }, together }, added) {
  const months = Math.max(invested.months, kept.months)
  const isSame = invested.months === kept.months || invested.usual === 0
  const span = months === 0
    ? 'Going by this month so far'
    : months === 1 ? 'Going by last month' : `Averages of ${isSame ? 'the last' : 'up to'} ${months} months`
  if (!together) return `${span}, from your ledger.`
  const names = added.length > 1 ? `${added.slice(0, -1).join(', ')} and ${added.at(-1)}` : added[0]
  return `${span}, from this ledger${names ? ` and from what ${names} added` : ''}.`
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

/** The same in a joint profile, with a colour for everyone who has a part in it. own: one's average month, and whether it is in */
function WorthTogether({ own, ...props }) {
  const isVisitor = props.brokers.areSamples
  return (
    <Card className="worth" aria-labelledby="worth-heading">
      <div>
        <div className="card-heading">
          <h2 id="worth-heading">Your portfolio together</h2>
          <RefreshMine {...props} />
        </div>
        <p className="worth-total"><Counter value={Math.round(props.together.total)} /></p>
        <Whose {...props} onTakeAveragesOut={own?.isIn && !isVisitor ? () => own.onShare(false) : undefined} />
        <Words {...props} />
        <AddMine {...props} />
        {own && !own.isIn && !isVisitor && (own.invested.usual !== 0 || own.kept.usual !== 0) && <AddAverages {...props} own={own} />}
      </div>
      <Places {...props} />
    </Card>
  )
}

/** The others see nothing of one's own ledger, so everyone adds their average month for themselves. */
function AddAverages({ profile, own }) {
  const [busy, setBusy] = useState(false)
  const inBold = ({ usual }) => <strong>{signed(Math.round(usual))}</strong>

  async function add() {
    setBusy(true)
    await own.onShare(true)
    setBusy(false)
  }

  return (
    <div className="add-averages">
      <p className="note">
        {Math.max(own.invested.months, own.kept.months) > 0
          ? <>In an average month you invest {inBold(own.invested)} and keep {inBold(own.kept)}</>
          : <>This month you invested {inBold(own.invested)} and kept {inBold(own.kept)} so far</>}
        , according to your own ledger. The estimates don’t count that yet. Once you add it, {whoSees(profile, own.name)} both amounts,
        too.
      </p>
      <button type="button" className="button wide" disabled={busy} onClick={add}>
        <Icon name="plus" />{busy ? 'Adding…' : 'Add my averages'}
      </button>
    </div>
  )
}

/** note: where the averages come from that the estimate goes by, or what to do if they lead nowhere */
function Target({ name, target, portfolio: { worth, together, pace }, today, note, onSet }) {
  const { year, amount } = target
  const progress = progressOf(target, worth, pace, today)
  const { share, toGo, expected, verdict } = progress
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
        </dl>
        {reached
          ? <p className="target-outlook">You are there. Time for a higher target?</p>
          : (
            <Estimate year={year} progress={progress} today={today}>
              {verdict === 'Behind' && pace.invested.usual > 0 && `With what you invest it will be ${money(Math.round(expected))} by then. `}
              {note}
            </Estimate>
          )}
        <button type="button" className="button wide" onClick={onSet}><Icon name="pencil" />Change target</button>
      </div>
    </Card>
  )
}

const Fact = ({ name, children }) => <div><dt>{name}</dt><dd>{children}</dd></div>

/** year: the one that the estimate is for. Without anything in the ledger or at a broker there is none. */
function NoTarget({ name, title, year, portfolio: { worth, pace }, today, note, onSet, children }) {
  const ways = waysUntil(year, worth, pace, today)
  const id = `no-target-${title}`
  return (
    <Card className="target" aria-labelledby={id}>
      <div className="target-parts empty">
        <LiquidRing fill={0} green={1}><Icon name="targets" /></LiquidRing>
        <div className="target-title">
          <p className="note">{name}</p>
          <h2 id={id}>{title}</h2>
        </div>
        <div className="target-outlook">
          <p>{children}</p>
          {(worth > 0 || ways.some(({ usual }) => usual !== 0)) && <EstimateFor year={year} worth={worth} ways={ways}>{note}</EstimateFor>}
        </div>
        <button type="button" className="button wide warm" onClick={onSet}><Icon name="plus" />Set target</button>
      </div>
    </Card>
  )
}

const RADIUS = 75.5 // of the ring, in a drawing that is 200 wide
const STEP = 1 / 40 // of the way round, from one light to the next
const END = 0.96 // the last place before the liquid's round beginning

/** The way to a target, once round. Lights go on ahead to where it is expected to be. parts: who has how much, or undefined. */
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
