import { useRef } from 'react'
import Icon from './Icon.jsx'
import './edit-menu.css'

/** What can be done with a line of a list. A list has one for all of its lines, and `chosen` is a ref to the one that it is for. */
export default function EditMenu({ id, chosen, onEdit, onDelete }) {
  const box = useRef(null)

  function choose(action) {
    box.current.hidePopover()
    action(chosen.current)
  }

  return (
    <div ref={box} id={id} popover="auto" className="edit-menu glass">
      <button type="button" onClick={() => choose(onEdit)}><Icon name="pencil" />Edit</button>
      <button type="button" onClick={() => choose(onDelete)}><Icon name="trash" />Delete</button>
    </div>
  )
}

/** The three dots of a line, beside which the menu with this id opens. onOpen should put that line into `chosen`. */
export function Dots({ menuId, title, onOpen }) {
  return (
    <button type="button" className="icon-button more" popoverTarget={menuId} aria-label={`Edit or delete ${title}`} onClick={onOpen}>
      <Icon name="more" />
    </button>
  )
}
