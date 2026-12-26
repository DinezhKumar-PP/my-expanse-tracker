import { lookOf } from '../categories.js'
import { money } from '../format.js'
import { titleOf } from '../ledger.js'
import { whenOf } from '../monthly.js'
import Icon from '../ui/Icon.jsx'
import './monthly.css'

/** One month of a monthly expense in a list. A press opens it. */
export default function PaymentRow({ payment, labels, withNames, onOpen }) {
  const { item, state, amount } = payment
  return (
    <button type="button" className="payment" onClick={() => onOpen(payment)}>
      <img src={lookOf(item.category).icon} alt="" />
      <span className="payment-name">{titleOf(item, labels)}</span>
      <span className="payment-when" data-state={state}>{whenOf(payment)}{withNames && ` · ${item.by}`}</span>
      <span className="payment-amount">{money(amount)}</span>
      <span className="payment-mark" data-state={state}><Icon name={state === 'paid' ? 'check' : 'pencil'} /></span>
    </button>
  )
}
