import { useId, useRef, useState } from 'react'
import { canBeRead, isInUse, lagOf, totalOf } from '../brokers.js'
import { isFromToday, money, shortMoney, timeOrDay } from '../format.js'
import { sumOf } from '../insights.js'
import { whoSees } from '../profiles.js'
import Card from '../ui/Card.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { Details, Nothing, Refresh } from './Invested.jsx'
import Vials, { Parts } from './Vials.jsx'

/**
 * What the people in a joint profile have invested, added up. Everyone has a colour, which is their layer in the test tubes.
 * What someone has at their brokers is only in it once they have added it.
 */
export default function Together(props) {
  const { together, brokers } = props
  return (
    <Card className="invested" aria-labelledby="invested-heading" aria-busy={brokers.asking}>
      <div className="card-heading">
        <h2 id="invested-heading">Investments</h2>
        <RefreshMine {...props} />
      </div>
      <p className="invested-total"><Counter value={Math.round(together.total)} /></p>
      <Whose {...props} />
      <Words {...props} />
      <Places {...props} />
      <AddMine {...props} />
    </Card>
  )
}

/** Reads one's own brokers again. The others do that on their own pages. */
export function RefreshMine({ together, brokers, onRefresh }) {
  const me = together.people.find(({ isMe }) => isMe)
  if (!me?.hasAdded || !brokers.list) return null
  return <Refresh brokers={brokers.list} areSamples={brokers.areSamples} asking={brokers.asking} onRefresh={onRefresh} />
}

/**
 * The people with their colours. One's own brokers can be taken out again right here, and so can one's average month.
 * onTakeAveragesOut: undefined where there is none in the profile
 */
export function Whose({ together, brokers, onConnect, onShare, onTakeAveragesOut }) {
  const menuId = useId()
  const menu = useRef(null)
  const brokersAreIn = ({ isMe, hasAdded }) => isMe && hasAdded && !brokers.areSamples
  const canTakeOut = (person) => brokersAreIn(person) || (person.isMe && onTakeAveragesOut !== undefined)
  const choose = (action) => {
    menu.current.hidePopover()
    action()
  }
  const hasNoBroker = brokers.list !== null && !brokers.list.some(isInUse)
  const connect = <button type="button" className="link" onClick={onConnect}>Connect a broker</button>
  return (
    <>
      <Parts
        parts={together.people.map((person) => ({
          ...person,
          amount: person.hasAdded || person.putIn !== 0 ? person.total : null,
          note: person.isMe && hasNoBroker && person.putIn === 0 && together.total !== 0 ? connect : noteOn(person),
          action: canTakeOut(person) && (
            <button type="button" className="icon-button more" popoverTarget={menuId} aria-label="Change what is yours in here">
              <Icon name="more" />
            </button>
          ),
        }))}
      />
      {together.people.some(canTakeOut) && (
        <div ref={menu} id={menuId} popover="auto" className="edit-menu glass">
          {together.people.some(brokersAreIn) && (
            <button type="button" onClick={() => choose(() => onShare(false))}>
              <Icon name="close" />Take {onTakeAveragesOut ? 'my investments' : 'mine'} out
            </button>
          )}
          {onTakeAveragesOut && (
            <button type="button" onClick={() => choose(onTakeAveragesOut)}><Icon name="close" />Take my averages out</button>
          )}
        </div>
      )}
    </>
  )
}

/** That there is no amount yet or, about someone else's, from when it is if that was not today. The words tell it of one's own. */
function noteOn({ isMe, hasAdded, read, putIn }) {
  if (!hasAdded && putIn === 0) return 'Not added yet'
  const [since] = read.map(({ readAt }) => readAt).sort()
  return isMe || !since || isFromToday(since) ? undefined : timeOrDay(since)
}

/** What is still missing or, if nothing is, what the total is made of. */
export function Words({ profile, together, brokers, onConnect }) {
  return <p className="note">{wordsFor(profile, together, brokers, onConnect)}</p>
}

function wordsFor(profile, { people, total }, brokers, onConnect) {
  if (brokers.areSamples) return 'Sample amounts. To see yours, create an account.'
  const me = people.find(({ isMe }) => isMe)
  const mine = brokers.list?.filter(({ readAt }) => readAt) ?? []
  if (me && !me.hasAdded && mine.length > 0) {
    const instead = me.putIn === 0 ? '' : `, and it counts instead of your ${money(me.putIn)} from this ledger`
    return `Your ${money(Math.round(sumOf(mine.map(totalOf))))} is not in here yet. Once you add it, ${whoSees(profile, me.name)} it, too${instead}.`
  }
  if (me?.hasAdded && mine.some(lagOf)) return <Details read={mine} onApprove={brokers.askOnReturn} onConnect={onConnect} />
  const keyed = brokers.list?.find(({ hasKey }) => hasKey)
  if (total === 0 || (keyed && mine.length === 0)) return <Nothing keyed={keyed} onApprove={brokers.askOnReturn} />
  const read = people.flatMap((person) => person.read)
  const putIn = sumOf(people.map((person) => person.putIn))
  const [shares, cash] = ['shares', 'cash'].map((kind) => shortMoney(sumOf(read.map((broker) => broker[kind]))))
  if (read.length === 0) return 'Put into savings and investments, from this ledger'
  return `${shares} in shares, ${cash} in cash${putIn === 0 ? '' : `, ${shortMoney(putIn)} from this ledger`}`
}

/** A test tube for every broker and, if it is needed, one for the ledger. */
export function Places({ together: { people, places, total }, brokers, onConnect }) {
  const me = people.find(({ isMe }) => isMe)
  const own = (code) => brokers.list?.find((broker) => broker.code === code)
  return (
    <Vials
      items={places.map(({ code, label, amounts }) => {
        const known = amounts.filter((amount) => amount !== null)
        const broker = own(code)
        return {
          id: code,
          label,
          amount: known.length > 0 ? sumOf(known) : null,
          parts: people.map(({ name, color }, index) => ({ name, color, amount: amounts[index] ?? 0 })),
          isAsking: brokers.asking && me?.hasAdded && broker && canBeRead(broker),
          onConnect: total !== 0 && broker && !isInUse(broker) ? onConnect : undefined,
        }
      })}
    />
  )
}

/** Nobody can add anything but their own. */
export function AddMine({ together, brokers, onConnect, onShare }) {
  const [busy, setBusy] = useState(false)
  const me = together.people.find(({ isMe }) => isMe)
  if (!me || brokers.areSamples || !brokers.list) return null

  async function add() {
    setBusy(true)
    await onShare(true)
    setBusy(false)
  }

  if (!me.hasAdded && brokers.list.some(({ readAt }) => readAt)) {
    return <button type="button" className="button wide warm" disabled={busy} onClick={add}><Icon name="plus" />{busy ? 'Adding…' : 'Add mine'}</button>
  }
  if (together.total !== 0 || brokers.list.some(isInUse)) return null
  return <button type="button" className="button wide" onClick={onConnect}><Icon name="plus" />Connect a broker</button>
}
