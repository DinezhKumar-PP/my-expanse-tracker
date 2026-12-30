import { useEffect, useRef, useState } from 'react'
import { money, shortMoney } from '../format.js'
import { prefersStillness } from '../scene/sky.js'
import Counter from '../ui/Counter.jsx'
import { useLayers } from '../ui/layers.js'
import Painting from '../ui/Painting.jsx'
import vial from './vial.glsl?raw'

const LEAST = 0.05 // so that a small amount does not look like none
const SPRING = { stiffness: 38, damping: 9 }

/**
 * Test tubes next to each other, as full as their amounts are compared with the largest one.
 * items: [{ id, label, amount, parts, isOld, isAsking, onConnect }]. The amount is null if there is none. parts: [{ name, color,
 * amount }], the layers from the bottom up. If they belong to several people, a tube tells who has how much in it.
 */
export default function Vials({ items }) {
  const list = useRef(null)
  const [open, setOpen] = useState(null) // the id of the one that tells it
  const largest = Math.max(0, ...items.map(({ amount }) => amount))

  useEffect(() => {
    if (open === null) return
    const close = ({ type, key, target }) => {
      if (type === 'keydown' ? key === 'Escape' : !list.current.contains(target)) setOpen(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <ul ref={list} className="vials">
      {items.map((item) => (
        <Vial
          key={item.id}
          {...item}
          share={largest > 0 ? Math.max(0, item.amount) / largest : 0}
          isOpen={item.id === open}
          onOpen={(isOpen) => setOpen(isOpen ? item.id : null)}
        />
      ))}
    </ul>
  )
}

function Vial({ label, amount, parts, isOld, isAsking, onConnect, share, isOpen, onOpen }) {
  const theirs = parts.filter((part) => part.name && part.amount)
  const tube = <Tube share={share} parts={parts} asking={isAsking} />
  return (
    <li className={isOld ? 'old' : undefined}>
      <span className="vial-amount">
        {amount !== null
          ? <Amount amount={amount} />
          : onConnect && <button type="button" className="link" aria-label={`Connect ${label}`} onClick={onConnect}>Connect</button>}
      </span>
      {theirs.length > 0 ? (
        <button
          type="button"
          className="vial-button"
          aria-label={`${label}: ${theirs.map((part) => `${part.name} ${money(Math.round(part.amount))}`).join(', ')}`}
          onPointerEnter={(event) => { if (event.pointerType === 'mouse') onOpen(true) }}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') onOpen(false) }}
          onClick={() => onOpen(true)}
          onFocus={() => onOpen(true)}
          onBlur={() => onOpen(false)}
        >
          {tube}
        </button>
      ) : tube}
      <span className="vial-name">{label}</span>
      {isOpen && theirs.length > 0 && (
        <div className="vial-tip" aria-hidden="true">
          <p>{label}</p>
          <Parts parts={theirs} still />
        </div>
      )}
    </li>
  )
}

/**
 * Who has how much, which is also what the colours mean. parts: [{ name, color, amount, note, action }]. The note stands next to
 * the name, or in place of the amount if that is null. The amounts count up to what they are, unless they should keep still.
 */
export function Parts({ parts, still }) {
  return (
    <ul className="parts">
      {parts.map(({ name, color, amount, note, action }) => (
        <li key={name} className={amount === null ? 'without' : undefined} style={{ '--gel': color }}>
          <span className="part-name">{name}{note && amount !== null && <> <span className="part-note">{note}</span></>}</span>
          <span className="part-end">
            {amount === null
              ? <span className="part-note">{note}</span>
              : <span className="part-amount">{still ? money(Math.round(amount)) : <Counter value={Math.round(amount)} />}</span>}
            {action}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** In full, or shortened where there is no room for that. */
function Amount({ amount }) {
  return (
    <>
      <span className="long"><Counter value={Math.round(amount)} /></span>
      <span className="short" aria-hidden="true">{shortMoney(amount)}</span>
    </>
  )
}

/** A test tube that is filled to a share of its height, from 0 to 1. */
function Tube({ share, parts, asking }) {
  const { uniforms, speed } = useLayers(parts, share, SPRING, LEAST)
  const stir = useRef(0)

  function values() {
    const least = asking && !prefersStillness() ? 0.45 : 0 // it sloshes until the broker has answered
    stir.current = Math.min(1, Math.max(stir.current * 0.975, speed() * 1.4, least))
    return { ...uniforms(), uStir: stir.current < 0.004 ? 0 : stir.current }
  }

  return <Painting className="vial" shader={vial} values={values} />
}
