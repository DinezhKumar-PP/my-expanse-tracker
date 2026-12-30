import { canBeRead, lagOf, lookOf, totalOf } from '../brokers.js'
import { shortMoney, timeOrDay } from '../format.js'
import { sumOf } from '../insights.js'
import { fullNameOf, shortNameOf } from '../period.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import Vials, { Parts } from './Vials.jsx'

const GREEN = '#0f9d63' // the same as --green

/** The money at the brokers today, with a test tube for each. */
export default function AtBrokers({ brokers, areSamples, asking, onRefresh, onApprove, onConnect }) {
  const read = brokers.filter(({ readAt }) => readAt)
  return (
    <Card className="invested" aria-labelledby="invested-heading" aria-busy={asking}>
      <div className="card-heading">
        <h2 id="invested-heading">Investments</h2>
        <Refresh brokers={brokers} areSamples={areSamples} asking={asking} onRefresh={onRefresh} />
      </div>
      {read.length > 0 && <p className="invested-total"><Counter value={Math.round(sumOf(read.map(totalOf)))} /></p>}
      <Note brokers={brokers} areSamples={areSamples} onApprove={onApprove} onConnect={onConnect} />
      <BrokerVials brokers={brokers} asking={asking} onConnect={read.length > 0 ? onConnect : undefined} />
      {read.length === 0 && <button type="button" className="button wide" onClick={onConnect}><Icon name="plus" />Connect a broker</button>}
    </Card>
  )
}

/** A test tube for each broker, in its own colour. */
export function BrokerVials({ brokers, asking, onConnect }) {
  return (
    <Vials
      items={brokers.map((broker) => {
        const amount = broker.readAt ? totalOf(broker) : null
        return {
          id: broker.code,
          label: broker.label,
          amount,
          parts: [{ color: lookOf(broker).color, amount: amount ?? 0 }],
          isOld: amount !== null && lagOf(broker) !== null,
          isAsking: asking && canBeRead(broker),
          onConnect,
        }
      })}
    />
  )
}

export function Refresh({ brokers, areSamples, asking, onRefresh }) {
  if (areSamples || !brokers.some(canBeRead)) return null
  return (
    <button type="button" className="link refresh" disabled={asking} onClick={onRefresh}>
      <Icon name="refresh" />{asking ? 'Reading…' : 'Refresh'}
    </button>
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
export function Nothing({ keyed, onApprove }) {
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
 * there today, so this comes from the ledger. The last test tube is the one on screen, after the two before it. In a joint
 * profile, people: [{ name, color, total }], and each of the tubes has one amount for every one of them.
 */
export function PutAway({ lately, people }) {
  const { invested, ...period } = lately.at(-1)
  const words = invested === 0 ? 'Nothing was put in during' : invested > 0 ? 'Put in during' : 'Taken out in'
  return (
    <Card className="invested" aria-labelledby="invested-heading">
      <h2 id="invested-heading">Investments</h2>
      <p className="invested-total"><Counter value={Math.round(Math.abs(invested))} /></p>
      <p className="note">{words} {fullNameOf(period)}</p>
      {people && <Parts parts={people.map(({ name, color, total }) => ({ name, color, amount: total }))} />}
      <Vials
        items={lately.map((item) => ({
          id: shortNameOf(item),
          label: shortNameOf(item),
          amount: item.invested,
          parts: people
            ? people.map(({ name, color }, index) => ({ name, color, amount: item.amounts[index] }))
            : [{ color: GREEN, amount: item.invested }],
        }))}
      />
    </Card>
  )
}
