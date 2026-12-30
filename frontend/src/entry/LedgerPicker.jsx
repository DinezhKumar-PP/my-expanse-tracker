import { AnimatePresence } from 'motion/react'
import { useId } from 'react'
import { isJoint, titleOf } from '../profiles.js'
import DropDown from '../ui/DropDown.jsx'
import Folding from '../ui/Folding.jsx'
import Icon from '../ui/Icon.jsx'
import Pills from '../ui/Pills.jsx'

/**
 * Asks whether a new entry is for a joint profile or only for oneself, among the ledgers from ledgersFor. The joint one is the
 * one that Joint stands for. If there are several, a list lets one choose another.
 */
export default function LedgerPicker({ ledgers, joint, chosen, onChoose }) {
  const id = useId()
  const joints = ledgers.filter(isJoint)
  return (
    <div>
      <Pills
        label="Who it is for"
        className="entry-types for-whom"
        options={[
          { value: joint.id, label: <Choice icon="people" name="Joint" about={titleOf(joint, ledgers)} /> },
          { value: ledgers.at(-1).id, label: <Choice icon="person" name="Individual" about="Only you see it" /> },
        ]}
        value={chosen.id}
        onChoose={(wanted) => onChoose(ledgers.find((item) => item.id === wanted))}
      />
      <AnimatePresence initial={false}>
        {joints.length > 1 && isJoint(chosen) && (
          <Folding key="which">
            <div className="field which-joint">
              <label htmlFor={id}>Joint profile</label>
              <DropDown
                id={id}
                label="Joint profile"
                options={joints.map((item) => ({ value: item.id, label: titleOf(item, ledgers) }))}
                value={joint.id}
                onChoose={(wanted) => onChoose(joints.find((item) => item.id === Number(wanted)))}
              />
            </div>
          </Folding>
        )}
      </AnimatePresence>
    </div>
  )
}

function Choice({ icon, name, about }) {
  return <><Icon name={icon} /><span>{name}<small>{about}</small></span></>
}
