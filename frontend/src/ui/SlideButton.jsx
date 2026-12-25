import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { BOUNCY, SPRING } from './motion.js'

const FAR_ENOUGH = 0.8 // of the way, when the knob is let go

/**
 * A button that is pressed by sliding its knob to the end. A click or the keyboard slides it too, for
 * anyone who can't drag. onSlide returns a promise of true when it worked. Otherwise the knob slides back.
 */
export default function SlideButton({ label, doneLabel, tone = 'warm', onSlide }) {
  const track = useRef(null)
  const knob = useRef(null)
  const dragged = useRef(false)
  const [reach, setReach] = useState(1)
  const [state, setState] = useState('ready') // 'ready', 'working' or 'done'
  const x = useMotionValue(0)
  const trail = useTransform(x, (now) => `calc(${now}px + var(--knob) + 2 * var(--rim))`)
  const labelOpacity = useTransform(x, (now) => Math.max(0, 1 - (now / reach) * 1.8))

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      const spare = track.current.clientWidth - knob.current.offsetWidth - 2 * knob.current.offsetLeft
      setReach(Math.max(1, spare))
    })
    observer.observe(track.current)
    return () => observer.disconnect()
  }, [])

  async function finish() {
    if (state !== 'ready') return
    setState('working')
    await animate(x, reach, SPRING)
    if (await onSlide()) {
      setState('done')
      setTimeout(() => {
        setState('ready')
        animate(x, 0, SPRING)
      }, 1600)
    } else {
      setState('ready')
      animate(x, 0, BOUNCY)
    }
  }

  return (
    <div ref={track} className={`slide ${tone} ${state}`}>
      <motion.span className="slide-trail" style={{ width: trail }} />
      <motion.span className="slide-label" style={{ opacity: labelOpacity }} aria-hidden="true">{label}</motion.span>
      <span className="slide-done" aria-hidden="true">{doneLabel}</span>
      <motion.button
        ref={knob}
        type="button"
        className="slide-knob"
        aria-label={state === 'done' ? doneLabel : label}
        style={{ x }}
        drag={state === 'ready' ? 'x' : false}
        dragConstraints={{ left: 0, right: reach }}
        dragElastic={0.03}
        dragMomentum={false}
        whileTap={{ scale: 0.94 }}
        onPointerDown={() => { dragged.current = false }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={() => (x.get() > reach * FAR_ENOUGH ? finish() : animate(x, 0, BOUNCY))}
        onClick={() => { if (!dragged.current) finish() }}
      >
        <Icon name={state === 'done' ? 'check' : 'arrow'} />
      </motion.button>
    </div>
  )
}
