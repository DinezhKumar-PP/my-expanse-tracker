import { useId } from 'react'

/** A labelled input (or select, with as="select") with its hint or error underneath. */
export default function Field({ label, error, hint, as: Control = 'input', ...props }) {
  const id = useId()
  const note = error || hint
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Control
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        {...props}
      />
      {note && <p id={`${id}-note`} className={error ? 'error' : 'hint'}>{note}</p>}
    </div>
  )
}
