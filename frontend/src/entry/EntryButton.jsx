import { Dots } from '../ui/EditMenu.jsx'
import Icon from '../ui/Icon.jsx'

/** The three dots of an entry. One that was paid for a month can't be changed, and has a tick instead that opens the payment. */
export default function EntryButton({ entry, title, isPayment, menuId, onChoose, onEdit }) {
  if (!isPayment) return <Dots menuId={menuId} title={title} onOpen={() => onChoose(entry)} />
  return (
    <button type="button" className="icon-button more" aria-label={`Open ${title}`} onClick={() => onEdit(entry)}>
      <Icon name="check" />
    </button>
  )
}
