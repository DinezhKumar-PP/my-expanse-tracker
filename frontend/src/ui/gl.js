// The little WebGL that the lake and the glass objects need: a fragment shader drawn over a whole canvas.

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }`

const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
`

/** Compiles a fragment shader. It is ready a little later, because the driver compiles in the background. */
export function createProgram(gl, fragment) {
  const program = gl.createProgram()
  const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, HEAD + fragment]].map(([type, source]) => {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)
  const background = gl.getExtension('KHR_parallel_shader_compile')
  let setters = null

  /** False while the driver is still compiling. Asking for more before that would freeze the page. */
  function isReady() {
    if (setters) return true
    if (background && !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) return false
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const reason = [...shaders.map((shader) => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(program)].join('\n')
      throw new Error(`Shader failed to compile: ${reason}`)
    }
    setters = uniformSetters(gl, program)
    return true
  }

  function draw(uniforms) {
    gl.useProgram(program)
    for (const [name, value] of Object.entries(uniforms)) setters.get(name)?.(value)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return { isReady, draw }
}

/** '#ff8000' as a shader wants it: [1, 0.5, 0]. */
export const rgbOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)

function uniformSetters(gl, program) {
  const setters = new Map()
  let unit = 0
  gl.useProgram(program)
  for (let index = 0; index < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); index++) {
    const { name, type } = gl.getActiveUniform(program, index)
    const place = gl.getUniformLocation(program, name)
    const list = (value) => (typeof value === 'number' ? [value] : value)
    const setter = {
      [gl.FLOAT]: (value) => gl.uniform1fv(place, list(value)),
      [gl.FLOAT_VEC2]: (value) => gl.uniform2fv(place, value),
      [gl.FLOAT_VEC3]: (value) => gl.uniform3fv(place, value),
      [gl.FLOAT_VEC4]: (value) => gl.uniform4fv(place, value),
    }[type]
    if (setter) {
      setters.set(name.replace('[0]', ''), setter)
    } else { // a picture
      const own = unit++
      gl.uniform1i(place, own)
      setters.set(name, (texture) => {
        gl.activeTexture(gl.TEXTURE0 + own)
        gl.bindTexture(gl.TEXTURE_2D, texture)
      })
    }
  }
  return setters
}

/** Loads a picture into a texture, without holding up the page while it is decoded. */
export async function loadTexture(gl, url) {
  const response = await fetch(url)
  const picture = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' })
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE15) // a slot no shader here uses, so nothing being drawn is disturbed
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  picture.close()
  return texture
}

/** 256 by 256 random dots that repeat in every direction. Clouds, mist and waves are made from it. */
export function noiseTexture(gl) {
  const size = 256
  const dots = crypto.getRandomValues(new Uint8Array(size * size))
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE15)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, dots)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  return texture
}
