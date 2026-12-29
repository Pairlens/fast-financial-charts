import { afterAll, afterEach, beforeEach } from 'bun:test'

import { CustomSeriesRegistry } from '../core/custom-series/registry'
import { CustomSeriesStore } from '../core/custom-series/store'
import { createDefaultDrawingRegistry } from '../core/drawings/registry'
import { ChartStore } from '../core/engine/chart-store'
import { DrawingEditor } from '../core/engine/drawing-editor'
import { DrawingHistory } from '../core/engine/drawing-history'
import { ChartInput } from '../core/engine/input/chart-input'
import { PaneManager } from '../core/engine/pane-manager'
import { Plot } from '../core/engine/plot'
import { ViewportMotion } from '../core/engine/viewport-motion'
import { makeBars } from './fixtures'
import type { ChartEvent, ChartOptions } from '../types'

export const WIDTH = 900
export const HEIGHT = 600
const GLOBALS = [
  'window',
  'HTMLElement',
  'requestAnimationFrame',
  'cancelAnimationFrame',
] as const
const before = GLOBALS.map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
)

const define = (name: string, value: unknown): void => {
  Object.defineProperty(globalThis, name, { configurable: true, value })
}

class FakeElement extends EventTarget {
  style = { cursor: '' }
  getBoundingClientRect = () => ({ left: 0, top: 0 })
  setPointerCapture = () => undefined
}

let page: EventTarget
let frames: Map<number, (now: number) => void>

/** Closed after every test: an open chart keeps the keyboard of the page. */
const open = new Set<ChartInput>()

/** A page for the tests of one file, with keys and frames of its own. */
export const useFakePage = (): void => {
  beforeEach(() => {
    page = new EventTarget()
    frames = new Map()
    let ids = 0
    define('window', page)
    define('HTMLElement', FakeElement)
    define('requestAnimationFrame', (step: (now: number) => void) => {
      ids += 1
      frames.set(ids, step)
      return ids
    })
    define('cancelAnimationFrame', (id: number) => frames.delete(id))
  })

  afterEach(() => {
    for (const input of open) input.dispose()
    open.clear()
  })

  afterAll(() => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete (globalThis as Record<string, unknown>)[name]
    }
  })
}

/** The input of a chart, with everything it needs but the canvases. */
export const createChart = (options: Partial<ChartOptions> = {}) => {
  const bars = makeBars(300)
  const allOptions = { series: [{ id: 'A', bars }], timeframe: '1m', ...options }
  const store = new ChartStore(allOptions as ChartOptions)
  const host = {
    store,
    options: () => allOptions as ChartOptions,
    markDirty: () => undefined,
  }
  const plot = new Plot(host)
  plot.layout = {
    width: WIDTH,
    height: HEIGHT,
    mainHeight: HEIGHT,
    indicatorHeight: 0,
  }
  plot.setFrames({
    range: { min: 90, max: 300 },
    mode: 'normal',
    basePrice: 0,
  })
  const motion = new ViewportMotion(host, plot)
  const history = new DrawingHistory(store)
  const editor = new DrawingEditor(
    host,
    plot,
    createDefaultDrawingRegistry(),
    history,
  )
  const told: Array<ChartEvent> = []
  const changes: Array<string> = []
  store.subscribe({
    onDrawingsChange: (all, reason) => {
      changes.push(reason)
      history.record(all)
    },
    onEvent: (event) => told.push(event),
    // The engine does this in a chart.
    onStateChange: (reason) => {
      if (reason === 'tool') editor.followTool()
      if (reason === 'selection') editor.followSelection()
    },
  })
  const canvas = new FakeElement()
  const input = new ChartInput({
    host,
    plot,
    motion,
    history,
    editor,
    panes: new PaneManager(),
    customSeries: new CustomSeriesStore(new CustomSeriesRegistry()),
    canvas: canvas as unknown as HTMLElement,
    onPanesResized: () => undefined,
  })
  open.add(input)

  const send = (type: string, x: number, y: number, more = {}): void => {
    const event = new Event(type, { cancelable: true })
    canvas.dispatchEvent(
      Object.assign(event, { clientX: x, clientY: y, button: 0, ...more }),
    )
  }
  const click = (x: number, y: number, more = {}): void => {
    send('pointermove', x, y, more)
    send('pointerdown', x, y, more)
    send('pointerup', x, y, more)
  }
  canvas.dispatchEvent(new Event('pointerenter'))

  return {
    store,
    plot,
    history,
    input,
    editor,
    canvas,
    send,
    click,
    move: (x: number, y: number, more = {}) => send('pointermove', x, y, more),
    drag: (from: [number, number], to: [number, number], more = {}) => {
      send('pointerdown', ...from, more)
      send('pointermove', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, more)
      send('pointermove', ...to, more)
      send('pointerup', ...to, more)
    },
    wheel: (x: number, y: number, more: object) =>
      send('wheel', x, y, { deltaX: 0, deltaY: 0, deltaMode: 0, ...more }),
    press: (key: string, more = {}) => {
      const event = new Event('keydown', { cancelable: true })
      page.dispatchEvent(Object.assign(event, { key, ...more }))
      return event
    },
    view: () => store.getStateRef().viewport,
    drawings: () => store.getStateRef().drawings,
    selectedId: () => store.getStateRef().selectedDrawingId,
    tool: () => store.getStateRef().activeTool,
    /** Why the host was told of its drawings, one after the other. */
    changes,
    /** The last thing the host was told under a name. */
    heard: <Type extends ChartEvent['type']>(type: Type) =>
      told.findLast((event) => event.type === type)?.payload as
        | Extract<ChartEvent, { type: Type }>['payload']
        | undefined,
  }
}

