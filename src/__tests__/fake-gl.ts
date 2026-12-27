type Buffer = { data: Float32Array }

type Pointer = { buffer: Buffer; size: number; stride: number; offset: number }

type VertexArray = { pointers: Map<string, Pointer>; divisors: Map<string, number> }

export type FakeDraw = {
  /** What the shader gets, item by item, in the order the attributes have. */
  items: Array<Array<number>>
  uniforms: Record<string, unknown>
}

const BYTES = 4

/**
 * A graphics card without pictures. It keeps what is uploaded and reads it back
 * the way a shader would, so a test sees what a draw call really draws: a wrong
 * offset, a stale bar or a missing upload is in there.
 */
export class FakeGl {
  readonly draws: Array<FakeDraw> = []

  /** Floats sent to the card, one number per call. */
  readonly uploads: Array<number> = []

  readonly gl: WebGL2RenderingContext

  private bound: Buffer | null = null

  private vao: VertexArray | null = null

  private readonly uniforms: Record<string, unknown> = {}

  constructor() {
    const setUniform = (name: string, value: unknown) => {
      this.uniforms[name] = value
    }
    const calls = {
      createProgram: () => ({}),
      createShader: () => ({}),
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getUniformLocation: (_program: unknown, name: string) => name,
      getAttribLocation: (_program: unknown, name: string) => name,
      createVertexArray: (): VertexArray => ({
        pointers: new Map(),
        divisors: new Map(),
      }),
      createBuffer: (): Buffer => ({ data: new Float32Array(0) }),
      bindVertexArray: (vao: VertexArray | null) => {
        this.vao = vao
      },
      bindBuffer: (_target: unknown, buffer: Buffer) => {
        this.bound = buffer
      },
      bufferData: (
        _target: unknown,
        source: Float32Array,
        _usage: unknown,
        from = 0,
        length = source.length - from,
      ) => {
        this.bound!.data = source.slice(from, from + length)
        this.uploads.push(length)
      },
      bufferSubData: (
        _target: unknown,
        byteOffset: number,
        source: Float32Array,
        from: number,
        length: number,
      ) => {
        // Throws, like the real one complains, when it does not fit.
        this.bound!.data.set(
          source.subarray(from, from + length),
          byteOffset / BYTES,
        )
        this.uploads.push(length)
      },
      vertexAttribPointer: (
        name: string,
        size: number,
        _type: unknown,
        _normalized: boolean,
        stride: number,
        offset: number,
      ) => {
        this.vao!.pointers.set(name, {
          buffer: this.bound!,
          size,
          stride: (stride || size * BYTES) / BYTES,
          offset: offset / BYTES,
        })
      },
      vertexAttribDivisor: (name: string, divisor: number) => {
        this.vao!.divisors.set(name, divisor)
      },
      uniform1f: setUniform,
      uniform4fv: setUniform,
      drawArrays: (_mode: unknown, first: number, count: number) => {
        this.read(first, count, 0)
      },
      drawArraysInstanced: (
        _mode: unknown,
        _first: number,
        _count: number,
        instances: number,
      ) => {
        this.read(0, instances, 1)
      },
    }
    // Constants are their own names, and what has no effect here does nothing.
    this.gl = new Proxy(calls, {
      get: (target, key) => {
        if (key in target) return target[key as keyof typeof target]
        return /^[A-Z0-9_]+$/.test(String(key)) ? key : () => undefined
      },
    }) as unknown as WebGL2RenderingContext
  }

  private read(first: number, count: number, divisor: number): void {
    const { pointers, divisors } = this.vao!
    const read = [...pointers].filter(
      ([name]) => (divisors.get(name) ?? 0) === divisor,
    )
    const items = Array.from({ length: count }, (_, index) =>
      read.flatMap(([name, { buffer, size, stride, offset }]) => {
        const at = (first + index) * stride + offset
        if (at + size > buffer.data.length) {
          throw new Error(`${name} of item ${first + index} was never uploaded`)
        }
        return Array.from(buffer.data.subarray(at, at + size))
      }),
    )
    this.draws.push({ items, uniforms: { ...this.uniforms } })
  }
}
