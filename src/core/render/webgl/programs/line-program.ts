import { compileProgram } from './compile'
import type { Rgba } from '../../color'

const LINE_VERT = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const LINE_FRAG = `#version 300 es
precision highp float;
uniform vec4 u_color;
out vec4 fragColor;
void main() {
  fragColor = u_color;
}
`

/**
 * One colour through points that are in clip space already. For what is made
 * anew in every frame: the lines of compared series and the volume bars.
 */
export class LineProgram {
  private gl: WebGL2RenderingContext

  private program!: WebGLProgram

  private vao!: WebGLVertexArrayObject

  private buffer!: WebGLBuffer

  private color: WebGLUniformLocation | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.initialize()
  }

  /** After a lost context everything on the graphics card is gone. */
  recreate(gl: WebGL2RenderingContext): void {
    this.gl = gl
    this.initialize()
  }

  /** `mode` is one of WebGL's own, a line through all points without it. */
  draw(points: Float32Array, color: Rgba, mode?: number): void {
    if (points.length < 4) return

    const { gl } = this
    gl.useProgram(this.program)
    gl.uniform4fv(this.color, color)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW)
    gl.drawArrays(mode ?? gl.LINE_STRIP, 0, points.length / 2)
    gl.bindVertexArray(null)
  }

  dispose(): void {
    const { gl } = this
    gl.deleteProgram(this.program)
    gl.deleteVertexArray(this.vao)
    gl.deleteBuffer(this.buffer)
  }

  private initialize(): void {
    const { gl } = this
    this.program = compileProgram(gl, 'flat lines', LINE_VERT, LINE_FRAG)
    this.color = gl.getUniformLocation(this.program, 'u_color')

    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    if (!vao || !buffer) {
      throw new Error('Failed to create the buffers for flat lines')
    }
    this.vao = vao
    this.buffer = buffer

    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    const position = gl.getAttribLocation(this.program, 'a_pos')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
  }
}
