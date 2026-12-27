import { FakeGl } from './fake-gl'

/** A pen that draws nothing and measures ten pixels for every text. */
const createPen = (canvas: FakeElement): CanvasRenderingContext2D =>
  new Proxy({ canvas } as Record<string, unknown>, {
    get: (target, key) => {
      if (key in target) return target[key as string]
      if (key === 'measureText') return () => ({ width: 10 })
      return () => ({ addColorStop: () => undefined })
    },
    set: (target, key, value) => {
      target[key as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D

export class FakeElement extends EventTarget {
  readonly children: Array<FakeElement> = []

  readonly style: Record<string, string> = {}

  readonly dataset: Record<string, string> = {}

  parent: FakeElement | null = null

  clientWidth = 800

  clientHeight = 500

  width = 0

  height = 0

  private context: unknown = null

  append(child: FakeElement): void {
    this.children.push(child)
    child.parent = this
  }

  remove(): void {
    const siblings = this.parent?.children
    siblings?.splice(siblings.indexOf(this), 1)
    this.parent = null
  }

  getContext(kind: string): unknown {
    if (!FakeElement.hasWebGL && kind === 'webgl2') return null
    this.context ??= kind === 'webgl2' ? new FakeGl().gl : createPen(this)
    return this.context
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 800, height: 500 }
  }

  setPointerCapture(): void {}

  releasePointerCapture(): void {}

  contains(): boolean {
    return true
  }

  static hasWebGL = true
}

/** A page of its own, with a clock that is moved by hand. */
export const openFakePage = () => {
  const frames = new Map<number, (time: number) => void>()
  let ids = 0
  let now = 1_000

  const page = Object.assign(new EventTarget(), {
    createElement: () => new FakeElement(),
    activeElement: null,
    body: null,
  })
  const globals: Record<string, unknown> = {
    document: page,
    window: Object.assign(new EventTarget(), { devicePixelRatio: 1 }),
    ResizeObserver: class {
      observe(): void {}
      disconnect(): void {}
    },
    requestAnimationFrame: (callback: (time: number) => void) => {
      ids += 1
      frames.set(ids, callback)
      return ids
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  }
  const before = new Map(
    Object.keys(globals).map((name) => [
      name,
      Object.getOwnPropertyDescriptor(globalThis, name),
    ]),
  )
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, {
      value,
      configurable: true,
      writable: true,
    })
  }

  return {
    host: () => new FakeElement(),
    /** What was asked for before the next picture. */
    frame: () => {
      now += 1000 / 60
      const waiting = Array.from(frames.values())
      frames.clear()
      for (const callback of waiting) callback(now)
    },
    close: () => {
      for (const [name, descriptor] of before) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor)
        else delete (globalThis as Record<string, unknown>)[name]
      }
    },
  }
}
