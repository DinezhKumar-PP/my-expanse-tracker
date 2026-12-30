import { useRef } from 'react'
import { canBeRead, lagOf, lookOf, totalOf } from '../brokers.js'
import { shortMoney, timeOrDay } from '../format.js'
import { sumOf } from '../insights.js'
import { fullNameOf, shortNameOf } from '../period.js'
import { prefersStillness } from '../scene/sky.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import { rgbOf } from '../ui/gl.js'
import Icon from '../ui/Icon.jsx'
import Painting from '../ui/Painting.jsx'
import { useGlide } from '../ui/useGlide.js'
import vial from './vial.glsl?raw'

const LEAST = 0.05 // so that a small amount does not look like none
const GREEN = '#0f9d63' // the same as --green

/** The money at the brokers today, with a test tube for each. */
export default function AtBrokers({ brokers, areSamples, asking, onRefresh, onApprove, onConnect }) {
  const read = brokers.filter(({ readAt }) => readAt)
  const largest = Math.max(0, ...read.map(totalOf))
  return (
    <Card className="invested" aria-labelledby="invested-heading" aria-busy={asking}>
      <div className="card-heading">
        <h2 id="invested-heading">Investments</h2>
        <Refresh brokers={brokers} areSamples={areSamples} asking={asking} onRefresh={onRefresh} />
      </div>
      {read.length > 0 && <p className="invested-total"><Counter value={Math.round(sumOf(read.map(totalOf)))} /></p>}
      <Note brokers={brokers} areSamples={areSamples} onApprove={onApprove} onConnect={onConnect} />
      <ul className="vials">
        {brokers.map((broker) => (
          <Vial
            key={broker.code}
            broker={broker}
            share={largest > 0 ? Math.max(0, totalOf(broker)) / largest : 0}
            asking={asking && canBeRead(broker)}
            onConnect={read.length > 0 ? onConnect : undefined}
          />
        ))}
      </ul>
      {read.length === 0 && <button type="button" className="button wide" onClick={onConnect}><Icon name="plus" />Connect a broker</button>}
    </Card>
  )
}

/**
 * The same on the overview of a joint profile, for whoever is looking: the others never get to see it, and it counts for nothing
 * there. It is about today, whichever month is on screen.
 */
export function MyBrokers({ brokers, areSamples, asking, onRefresh, onApprove, onConnect }) {
  const read = brokers.filter(({ readAt }) => readAt)
  return (
    <Card className="my-brokers" flat aria-labelledby="my-brokers-heading" aria-busy={asking}>
      <div>
        <h2 id="my-brokers-heading">Your investments today</h2>
        <p className="note only-you"><Icon name="lock" />Only you see this</p>
      </div>
      {read.length > 1 && <p className="invested-total"><Counter value={Math.round(sumOf(read.map(totalOf)))} /></p>}
      {read.length > 0 && <BrokerTiles read={read} />}
      <Note brokers={brokers} areSamples={areSamples} onApprove={onApprove} onConnect={onConnect} />
      <Refresh brokers={brokers} areSamples={areSamples} asking={asking} onRefresh={onRefresh} />
    </Card>
  )
}

function Refresh({ brokers, areSamples, asking, onRefresh }) {
  if (areSamples || !brokers.some(canBeRead)) return null
  return (
    <button type="button" className="link refresh" disabled={asking} onClick={onRefresh}>
      <Icon name="refresh" />{asking ? 'Reading…' : 'Refresh'}
    </button>
  )
}

/** Each of the brokers with its amount. */
export function BrokerTiles({ read }) {
  return (
    <ul className="broker-tiles">
      {read.map((broker) => (
        <li key={broker.code} style={{ '--gel': lookOf(broker).color }}>
          <span className="broker-tile" aria-hidden="true">{lookOf(broker).letters}</span>
          <span>{broker.label}<strong><Counter value={Math.round(totalOf(broker))} /></strong></span>
        </li>
      ))}
    </ul>
  )
}

/** Where the amounts are from or, as long as there are none, how to get them. */
function Note({ brokers, areSamples, onApprove, onConnect }) {
  const read = brokers.filter(({ readAt }) => readAt)
  return (
    <p className="note">
      {areSamples && 'Sample amounts. To see yours, create an account.'}
      {!areSamples && read.length > 0 && <Details read={read} onApprove={onApprove} onConnect={onConnect} />}
      {read.length === 0 && <Nothing keyed={brokers.find(({ hasKey }) => hasKey)} onApprove={onApprove} />}
    </p>
  )
}

/** What is needed before there is anything to show. */
function Nothing({ keyed, onApprove }) {
  if (!keyed) return 'Connect your brokers, and the money you have there shows up here.'
  const lag = lagOf(keyed)
  if (lag === 'silent') return `${keyed.label} isn’t answering. No amount is known yet`
  if (lag === 'missed') return 'Couldn’t refresh just now. No amount is known yet'
  return <>{keyed.label} shows up here after you <Approval broker={keyed} onApprove={onApprove} /></>
}

/** What the total is made of or, when part of it is only the last known amount, from when that is and why. */
export function Details({ read, onApprove, onConnect }) {
  const lag = ['expired', 'silent', 'missed'].find((reason) => read.some((broker) => lagOf(broker) === reason)) // what matters most
  if (!lag) {
    const [shares, cash] = ['shares', 'cash'].map((kind) => shortMoney(sumOf(read.map((broker) => broker[kind]))))
    return `${shares} in shares, ${cash} in cash`
  }
  const old = read.filter((broker) => lagOf(broker) === lag)
  const [since] = old.map(({ readAt }) => readAt).sort()
  const many = old.length > 1
  const who = many ? `${old.length} brokers` : old[0].label
  return (
    <>
      Last known amount{many && 's'}, {timeOrDay(since).replace(' ', '\u00a0')}.{' '}
      {lag === 'missed' && 'Couldn’t refresh just now'}
      {lag === 'silent' && `${who} ${many ? 'aren’t' : 'isn’t'} answering`}
      {lag === 'expired' && (!many && old[0].hasKey
        ? <>For today’s, <Approval broker={old[0]} onApprove={onApprove} /></>
        : <button type="button" className="link" onClick={onConnect}>{who} {many ? 'need new tokens' : 'needs a new token'}</button>)}
    </>
  )
}

/** Leads to where an API key is approved for the day. */
function Approval({ broker, onApprove }) {
  return (
    <a className="link away" href={lookOf(broker).page} target="_blank" rel="noreferrer" onClick={onApprove}>
      approve access<Icon name="away" />
    </a>
  )
}

/**
 * What was put into savings and investments in a month or a year that is not the current one. Brokers can only tell what is
 * there today, so this comes from the ledger. The last test tube is the one on screen, after the two before it.
 */
export function PutAway({ lately }) {
  const { invested, ...period } = lately.at(-1)
  const largest = Math.max(0, ...lately.map((item) => item.invested))
  const words = invested === 0 ? 'Nothing was put in during' : invested > 0 ? 'Put in during' : 'Taken out in'
  return (
    <Card className="invested" aria-labelledby="invested-heading">
      <h2 id="invested-heading">Investments</h2>
      <p className="invested-total"><Counter value={Math.round(Math.abs(invested))} /></p>
      <p className="note">{words} {fullNameOf(period)}</p>
      <ul className="vials">
        {lately.map((item, index) => (
          <li key={index}>
            <span className="vial-amount"><Amount amount={item.invested} /></span>
            <Tube share={largest > 0 ? Math.max(0, item.invested) / largest : 0} color={GREEN} />
            <span className="vial-name">{shortNameOf(item)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Vial({ broker, share, asking, onConnect }) {
  const { label, readAt } = broker
  return (
    <li className={readAt && lagOf(broker) ? 'old' : undefined}>
      <span className="vial-amount">
        {readAt
          ? <Amount amount={totalOf(broker)} />
          : onConnect && <button type="button" className="link" aria-label={`Connect ${label}`} onClick={onConnect}>Connect</button>}
      </span>
      <Tube share={share} color={lookOf(broker).color} asking={asking} />
      <span className="vial-name">{label}</span>
    </li>
  )
}

/** In full, or shortened where there is no room for that. */
function Amount({ amount }) {
  return (
    <>
      <span className="long"><Counter value={Math.round(amount)} /></span>
      <span className="short" aria-hidden="true">{shortMoney(amount)}</span>
    </>
  )
}

/** A test tube that is filled to a share of its height, from 0 to 1. */
function Tube({ share, color: tint, asking = false }) {
  const fill = useGlide(share > 0 ? Math.max(LEAST, share) : 0, { stiffness: 38, damping: 9 })
  const stir = useRef(0)
  const color = rgbOf(tint)

  function values() {
    const least = asking && !prefersStillness() ? 0.45 : 0 // it sloshes until the broker has answered
    stir.current = Math.min(1, Math.max(stir.current * 0.975, Math.abs(fill.getVelocity()) * 1.4, least))
    return { uFill: Math.max(0, fill.get()), uStir: stir.current < 0.004 ? 0 : stir.current, uColor: color }
  }

  return <Painting className="vial" shader={vial} values={values} />
}
