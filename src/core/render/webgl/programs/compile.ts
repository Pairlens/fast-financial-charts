const compileShader = (
  gl: WebGL2RenderingContext,
  type: number,
  name: string,
  source: string,
): WebGLShader => {
  const shader = gl.createShader(type)
  if (!shader) {
    throw new Error(`Failed to create a shader for ${name}`)
  }

  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader of ${name}: ${gl.getShaderInfoLog(shader)}`)
  }
  return shader
}

/** Build a shader program. `name` says in an error which one it was. */
export const compileProgram = (
  gl: WebGL2RenderingContext,
  name: string,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram => {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, name, vertexSource)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, name, fragmentSource)

  const program = gl.createProgram()
  if (!program) {
    throw new Error(`Failed to create the program for ${name}`)
  }

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program of ${name}: ${gl.getProgramInfoLog(program)}`)
  }

  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  return program
}
