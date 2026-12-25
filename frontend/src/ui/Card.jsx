import { motion, useReducedMotion, useSpring } from 'motion/react'
import { CARD } from './motion.js'

const TILT = 4 // degrees

/** A sheet of glass. It leans towards the pointer and catches light where the pointer is. */
export default function Card({ as = 'section', flat = false, className = '', children, ...props }) {
  const Sheet = motion[as]
  const still = useReducedMotion()
  const rotateX = useSpring(0, { stiffness: 150, damping: 18 })
  const rotateY = useSpring(0, { stiffness: 150, damping: 18 })

  function follow(event) {
    if (event.pointerType === 'touch') return
    const sheet = event.currentTarget
    const box = sheet.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    sheet.style.setProperty('--px', `${x * 100}%`)
    sheet.style.setProperty('--py', `${y * 100}%`)
    if (flat || still) return
    rotateX.set((0.5 - y) * TILT)
    rotateY.set((x - 0.5) * TILT)
  }

  function settle() {
    rotateX.set(0)
    rotateY.set(0)
  }

  return (
    <Sheet
      className={`glass card ${className}`}
      variants={CARD}
      style={{ rotateX, rotateY, transformPerspective: 1000 }}
      onPointerMove={follow}
      onPointerLeave={settle}
      {...props}
    >
      {children}
    </Sheet>
  )
}
