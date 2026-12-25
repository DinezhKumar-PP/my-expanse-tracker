// One WebGL context paints all the glass objects and hands each its picture. Browsers allow only a
// few contexts at a time, and this way every shader is compiled just once.

import { createProgram } from './gl.js'

let workshop // undefined: not opened yet, null: this browser has no WebGL 2

function open() {
  if (workshop !== undefined) return workshop
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false })
  canvas.addEventListener('webglcontextlost', () => { workshop = undefined })
  workshop = gl ? { canvas, gl, programs: new Map() } : null
  return workshop
}

/** Starts compiling a shader early, so that it is ready when it is first shown. */
export function prepare(shader) {
  const shop = open()
  if (shop && !shop.programs.has(shader)) shop.programs.set(shader, createProgram(shop.gl, shader))
  return shop?.programs.get(shader)
}

export const canPaint = () => open() !== null

/** Paints a shader over a 2D canvas. False if that is not possible yet. */
export function paint(context, shader, uniforms) {
  const program = prepare(shader)
  if (!program?.isReady()) return false
  const { canvas, gl } = workshop
  const { width, height } = context.canvas
  if (canvas.width < width) canvas.width = width
  if (canvas.height < height) canvas.height = height
  gl.viewport(0, 0, width, height)
  program.draw({ uSize: [width, height], ...uniforms })
  context.clearRect(0, 0, width, height)
  context.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
  return true
}
