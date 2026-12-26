import './drop-down.css'

/** A field that opens a list of choices: { value, label } and, for those that have one, the address of their icon. */
export default function DropDown({ id, label, options, value, onChoose }) {
  return (
    <select id={id} className="drop-down" aria-label={label} value={value} onChange={(event) => onChoose(event.target.value)}>
      {options.map(({ value: choice, label: text, icon }) => (
        <option key={choice} value={choice} style={icon && { '--icon': `url(${icon})` }}>{text}</option>
      ))}
    </select>
  )
}
