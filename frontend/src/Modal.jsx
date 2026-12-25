import { useEffect, useId, useRef, useState } from 'react'

/** A native dialog: Escape closes it, and the page behind it cannot be reached. */
export default function Modal({ title, onClose, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [opener] = useState(() => document.activeElement)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    return () => opener?.focus()
  }, [opener])

  return (
    <dialog ref={dialog} className="modal" aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}
