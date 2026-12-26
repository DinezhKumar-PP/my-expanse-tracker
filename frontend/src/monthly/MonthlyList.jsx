import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { lookOf } from '../categories.js'
import { money, MONTHS, today } from '../format.js'
import { sumOf } from '../insights.js'
import { titleOf } from '../ledger.js'
import { monthAfter, paymentsIn, periodOf, whenOf } from '../monthly.js'
import { timeOf } from '../period.js'
import Icon from '../ui/Icon.jsx'
import { SPRING } from '../ui/motion.js'
import './monthly.css'

const LAST_MONTH = '2100-12'

/**
 * All that comes back every month, in one month at a time: what is paid, what is not, and what to expect of those ahead. The offer
 * is a link below the list.
 */
export default function MonthlyList({ items, labels, month, withNames, offer, onMonth, onOpen, onAdd, onClose }) {
  const [direction, setDirection] = useState(1) // where the next month comes from
  const { year, month: number } = periodOf(month)
  const payments = paymentsIn(items, month)
  const first = [today().slice(0, 7), ...items.map(({ firstMonth }) => firstMonth)].sort()[0]

  function turn(count) {
    setDirection(count)
    onMonth(monthAfter(month, count))
  }

  if (items.length === 0) {
    return (
      <div className="monthly-list">
        <p className="nothing">
          Nothing comes back every month yet. Add an expense such as your rent, and choose <strong>Every month</strong> in the form.
        </p>
        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose}>Close</button>
          <button type="button" className="button warm" data-autofocus onClick={onAdd}><Icon name="plus" />Add the first</button>
        </div>
      </div>
    )
  }

  return (
    <div className="monthly-list">
      <div className="month-steps">
        <button type="button" className="round-button" aria-label="Previous month" disabled={month <= first} onClick={() => turn(-1)}>
          <span className="month-back"><Icon name="chevron" /></span>
        </button>
        <p role="status"><strong>{MONTHS[number - 1]} {year}</strong><span>{sumsOf(payments, timeOf(periodOf(month)))}</span></p>
        <button type="button" className="round-button" aria-label="Next month" disabled={month >= LAST_MONTH} onClick={() => turn(1)}>
          <Icon name="chevron" />
        </button>
      </div>
      <AnimatePresence initial={false} mode="popLayout" custom={direction}>
        <motion.ul
          key={month}
          className="payments"
          custom={direction}
          variants={{
            enter: (from) => ({ opacity: 0, x: from * 90 }),
            rest: { opacity: 1, x: 0 },
            leave: (to) => ({ opacity: 0, x: to * -90, transition: { duration: 0.16 } }),
          }}
          initial="enter"
          animate="rest"
          exit="leave"
          transition={SPRING}
        >
          {payments.map((payment) => {
            const { item, state, amount } = payment
            return (
              <li key={item.id}>
                <button type="button" className="payment" onClick={() => onOpen(payment)}>
                  <img src={lookOf(item.category).icon} alt="" />
                  <span className="payment-name">{titleOf(item, labels)}</span>
                  <span className="payment-when" data-state={state}>{whenOf(payment)}{withNames && ` · ${item.by}`}</span>
                  <span className="payment-amount">{money(amount)}</span>
                  <span className="payment-mark" data-state={state}><Icon name={state === 'paid' ? 'check' : 'pencil'} /></span>
                </button>
              </li>
            )
          })}
        </motion.ul>
      </AnimatePresence>
      {offer && <p className="monthly-offer">{offer}</p>}
      <div className="modal-actions">
        <button type="button" className="button" data-autofocus onClick={onClose}>Close</button>
        <button type="button" className="button warm" onClick={onAdd}><Icon name="plus" />Add another</button>
      </div>
    </div>
  )
}

/** "₹19,648 paid, ₹1,500 to pay" or, for a month ahead, "Estimated ₹21,148" */
function sumsOf(payments, time) {
  const sum = (states) => sumOf(payments.filter(({ state }) => states.includes(state)).map(({ amount }) => amount))
  const [paid, open] = [sum(['paid']), sum(['due', 'overdue', 'ahead'])]
  if (payments.length === 0) return 'Nothing in this month'
  if (paid === 0 && time === 'ahead') return `Estimated ${money(open)}`
  return [paid > 0 && `${money(paid)} paid`, open > 0 && `${money(open)} to pay`].filter(Boolean).join(', ') || 'Nothing to pay'
}
