import { AnimatePresence } from 'motion/react'
import { titleOf } from '../ledger.js'
import { monthAfter, paymentIn } from '../monthly.js'
import Modal from '../ui/Modal.jsx'
import MonthlyList from './MonthlyList.jsx'
import PaymentForm from './PaymentForm.jsx'
import StopMonthly from './StopMonthly.jsx'

/**
 * The dialogs about what comes back every month. The one that is open is { action: 'list', month }, or { action: 'payment' or
 * 'stop', month, id } for a month of one of them. With isFromList, that one leads back to the list.
 */
export default function MonthlyDialogs({ open, profile, items, labels, withNames, offer, onOpen, onChanged, onAdd, onSessionEnded }) {
  const payment = open?.id ? paymentOf(items, open) : null
  const back = () => onOpen(open.isFromList ? { action: 'list', month: open.month } : null)
  const done = (message) => {
    onChanged(message)
    back()
  }

  return (
    <AnimatePresence>
      {open?.action === 'list' && (
        <Modal key="list" title="Monthly payments" onClose={() => onOpen(null)}>
          <MonthlyList
            items={items}
            labels={labels}
            month={open.month}
            withNames={withNames}
            offer={offer}
            onMonth={(month) => onOpen({ ...open, month })}
            onOpen={({ item, month }) => onOpen({ action: 'payment', id: item.id, month, isFromList: true })}
            onAdd={() => onAdd(open.month)}
            onClose={() => onOpen(null)}
          />
        </Modal>
      )}
      {open?.action === 'payment' && payment && (
        <Modal key="payment" title={titleOf(payment.item, labels)} onClose={back}>
          <PaymentForm
            profile={profile}
            payment={payment}
            isAdjusting={!open.isFromList || payment.state === 'ahead'}
            labels={labels}
            withNames={withNames}
            onDone={done}
            onStop={() => onOpen({ ...open, action: 'stop' })}
            onClose={back}
            onSessionEnded={onSessionEnded}
          />
        </Modal>
      )}
      {open?.action === 'stop' && payment && (
        <Modal key="stop" title="Stop this monthly payment?" onClose={back}>
          <StopMonthly
            profile={profile}
            item={payment.item}
            month={payment.state === 'paid' ? monthAfter(open.month) : open.month}
            labels={labels}
            onDone={done}
            onCancel={() => onOpen({ ...open, action: 'payment' })}
            onSessionEnded={onSessionEnded}
          />
        </Modal>
      )}
    </AnimatePresence>
  )
}

function paymentOf(items, { id, month }) {
  const item = items.find((other) => other.id === id)
  return item ? paymentIn(item, month) : null
}
