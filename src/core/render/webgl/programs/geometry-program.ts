import { compileProgram } from './compile'
import type { ViewportUniforms } from '../shaders/viewport-uniforms'

const BYTES_PER_FLOAT = 4

/** The two triangles every instance is drawn on. */
const UNIT_SQUARE = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])

export type GeometrySpec = {
  /** For error messages. */
  name: string
  vertex: string
  fragment: string
  /** What one item is made of: a float each, in the order they lie in. */
  attributes: ReadonlyArray<string>
  /**
   * `instances`: every item is a rectangle of its own, placed by the shader on
   * `a_quad`. `strip`: the items are the corners of one ribbon.
   */
  shape: 'instances' | 'strip'
}

/**
 * The bars of a chart in one buffer on the graphics card.
 *
 * The buffer holds all bars in values that do not depend on the viewport, so
 * moving the chart changes a few uniforms and nothing else. A live tick
 * rewrites the items of its bar, and only what is on screen is drawn.
 */
export abstract class GeometryProgram {
  protected gl: WebGL2RenderingContext

  private readonly spec: GeometrySpec

  private program!: WebGLProgram

  private vao!: WebGLVertexArrayObject

  private buffer!: WebGLBuffer

  private square: WebGLBuffer | null = null

  private readonly uniforms = new Map<string, WebGLUniformLocation | null>()

  private attributes: Array<number> = []

  /** The item the attributes start at. WebGL2 cannot start at an instance. */
  private attributesFrom = 0

  /** What is, or is about to be, on the graphics card. Never shrinks. */
  private mirror = new Float32Array(0)

  constructor(gl: WebGL2RenderingContext, spec: GeometrySpec) {
    this.gl = gl
    this.spec = spec
    this.initialize()
  }

  /** After a lost context everything on the graphics card is gone. */
  recreate(gl: WebGL2RenderingContext): void {
    this.gl = gl
    this.initialize()
  }

  /**
   * Room for `count` items, to write them into. What was written before stays,
   * unless the room had to grow.
   */
  items(count: number): Float32Array {
    const needed = count * this.spec.attributes.length
    if (this.mirror.length < needed) {
      this.mirror = new Float32Array(needed)
    }
    return this.mirror
  }

  /** Bring the first `count` items to the graphics card. */
  upload(count: number): void {
    if (count <= 0) return
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      this.mirror,
      gl.DYNAMIC_DRAW,
      0,
      count * this.spec.attributes.length,
    )
  }

  /** The same for a few of them. There has to be room from an `upload`. */
  uploadPart(first: number, count: number): void {
    if (count <= 0) return
    const { gl } = this
    const floats = this.spec.attributes.length
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      first * floats * BYTES_PER_FLOAT,
      this.mirror,
      first * floats,
      count * floats,
    )
  }

  dispose(): void {
    const { gl } = this
    gl.deleteProgram(this.program)
    gl.deleteVertexArray(this.vao)
    gl.deleteBuffer(this.buffer)
    gl.deleteBuffer(this.square)
  }

  protected use(viewport: ViewportUniforms): void {
    const { gl } = this
    gl.useProgram(this.program)
    gl.uniform1f(this.uniform('u_xScale'), viewport.xScale)
    gl.uniform1f(this.uniform('u_xOffset'), viewport.xOffset)
    gl.uniform1f(this.uniform('u_yScale'), viewport.yScale)
    gl.uniform1f(this.uniform('u_yOffset'), viewport.yOffset)
    gl.uniform1f(this.uniform('u_halfW'), viewport.halfW)
    gl.uniform1f(this.uniform('u_viewportW'), viewport.viewportW)
    gl.uniform1f(this.uniform('u_viewportH'), viewport.viewportH)
  }

  /** Null, which WebGL ignores, for one the shader does not read. */
  protected uniform(name: string): WebGLUniformLocation | null {
    let location = this.uniforms.get(name)
    if (location === undefined) {
      location = this.gl.getUniformLocation(this.program, name)
      this.uniforms.set(name, location)
    }
    return location
  }

  protected drawItems(first: number, count: number): void {
    const { gl } = this
    gl.bindVertexArray(this.vao)
    if (this.spec.shape === 'strip') {
      gl.drawArrays(gl.TRIANGLE_STRIP, first, count)
    } else {
      if (this.attributesFrom !== first) this.pointAttributes(first)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    }
    gl.bindVertexArray(null)
  }

  private initialize(): void {
    const { gl, spec } = this
    this.uniforms.clear()
    this.program = compileProgram(gl, spec.name, spec.vertex, spec.fragment)

    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    if (!vao || !buffer) {
      throw new Error(`Failed to create the buffers for ${spec.name}`)
    }
    this.vao = vao
    this.buffer = buffer
    this.attributes = spec.attributes.map((name) =>
      gl.getAttribLocation(this.program, name),
    )

    gl.bindVertexArray(vao)
    if (spec.shape === 'instances') {
      this.square = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, this.square)
      gl.bufferData(gl.ARRAY_BUFFER, UNIT_SQUARE, gl.STATIC_DRAW)
      const corner = gl.getAttribLocation(this.program, 'a_quad')
      gl.enableVertexAttribArray(corner)
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    }
    for (const location of this.attributes) {
      gl.enableVertexAttribArray(location)
      if (spec.shape === 'instances') gl.vertexAttribDivisor(location, 1)
    }
    this.pointAttributes(0)
    gl.bindVertexArray(null)
  }

  private pointAttributes(first: number): void {
    const { gl } = this
    const stride = this.attributes.length * BYTES_PER_FLOAT
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    this.attributes.forEach((location, index) => {
      gl.vertexAttribPointer(
        location,
        1,
        gl.FLOAT,
        false,
        stride,
        first * stride + index * BYTES_PER_FLOAT,
      )
    })
    this.attributesFrom = first
  }
}
