import { useEffect, useEffectEvent, useRef } from 'react'
import { prefersStillness } from '../scene/sky.js'
import { onFrame, stir } from './ticker.js'
import { canPaint, paint } from './workshop.js'

const MOST_PIXELS_ACROSS = 900

/**
 * A canvas that a shader paints. values() returns the shader's uniforms, and is asked for every frame.
 * What is inside the element shows instead when the browser has no WebGL.
 */
export default function Painting({ shader, values, className, children }) {
  const host = useRef(null)
  const canvas = useRef(null)
  const read = useEffectEvent(values)

  useEffect(() => {
    if (!canPaint()) return host.current.classList.add('unpainted')
    const context = canvas.current.getContext('2d')
    const still = prefersStillness()
    let visible = true
    let shown = ''

    const sizes = new ResizeObserver(([{ contentRect }]) => {
      const scale = Math.min(devicePixelRatio, MOST_PIXELS_ACROSS / Math.max(contentRect.width, contentRect.height, 1))
      context.canvas.width = Math.max(1, Math.round(contentRect.width * scale))
      context.canvas.height = Math.max(1, Math.round(contentRect.height * scale))
      shown = ''
    })
    const views = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting })
    sizes.observe(canvas.current)
    views.observe(canvas.current)

    const stop = onFrame((now) => {
      if (!visible) return
      const uniforms = read()
      const state = Object.values(uniforms).join()
      const moving = state !== shown
      if (still && !moving) return
      if (paint(context, shader, { uTime: still ? 40 : (now / 1000) % 1000, ...uniforms })) {
        if (moving) stir(120)
        shown = state
      }
    })
    return () => {
      stop()
      sizes.disconnect()
      views.disconnect()
    }
  }, [shader])

  return (
    <div ref={host} className={`painting ${className ?? ''}`}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  )
}
