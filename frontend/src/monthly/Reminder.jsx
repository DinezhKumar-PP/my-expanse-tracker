import { motion } from 'motion/react'
import { useState } from 'react'
import { lookOf } from '../categories.js'
import { money } from '../format.js'
import { titleOf } from '../ledger.js'
import { whenOf } from '../monthly.js'
import Icon from '../ui/Icon.jsx'
import './monthly.css'

/**
 * A month that is not paid yet, with a button to change its amount and, if there is an onPay, one that marks it as paid. onPay
 * returns a promise of whether that worked. It is up to the list around it to let it go when the data without it arrives.
 */
export default function Reminder({ payment, labels, withNames, onPay, onAdjust }) {
  const { item, state, amount } = payment
  const [paid, setPaid] = useState(null) // the item that was just marked. New data brings a new one, so it only counts until then.
  const title = titleOf(item, labels)

  async function pay() {
    setPaid(item)
    if (!await onPay(payment)) setPaid(null)
  }

  return (
    <div className={onPay ? 'reminder payable' : 'reminder'}>
      <img src={lookOf(item.category).icon} alt="" />
      <span className="payment-name">{title}</span>
      <span className="reminder-line">
        <span className="payment-amount">{money(amount)}</span>{' '}
        <span className="payment-when" data-state={state}>{whenOf(payment)}{withNames && ` · ${item.by}`}</span>
      </span>
      <span className="reminder-actions">
        <button type="button" className="button" aria-label={`Adjust ${title}`} onClick={() => onAdjust(payment)}>Adjust</button>
        {onPay && (
          <motion.button
            type="button"
            className={state === 'ahead' ? 'button' : 'button warm'}
            aria-label={`Mark as paid: ${title}`}
            disabled={paid === item}
            whileTap={{ scale: 0.94 }}
            onClick={pay}
          >
            <Icon name="check" />Mark as paid
          </motion.button>
        )}
      </span>
    </div>
  )
}
