import { numberIn, UNITS } from '../format.js'
import DropDown from '../ui/DropDown.jsx'
import Field from '../ui/Field.jsx'

/** An amount as { number, unit }, because 5 lakhs are typed faster than 5,00,000. */
export default function UnitField({ value, onChange, ...field }) {
  return (
    <Field
      className="unit-field"
      value={value.number}
      onChange={(event) => onChange({ ...value, number: numberIn(event.target.value) })}
      placeholder="0"
      inputMode="decimal"
      autoComplete="off"
      {...field}
    >
      <DropDown label="Thousands, lakhs or crores" options={UNITS} value={value.unit} onChoose={(unit) => onChange({ ...value, unit })} />
    </Field>
  )
}
