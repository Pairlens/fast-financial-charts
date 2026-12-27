import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test'

import { CustomSeriesRegistry } from '../core/custom-series/registry'
import { CustomSeriesStore } from '../core/custom-series/store'
import { viewportSpan } from '../core/data/viewport-slicer'
import { createDefaultDrawingRegistry } from '../core/drawings/registry'
import { ChartStore } from '../core/engine/chart-store'
import { DrawingEditor } from '../core/engine/drawing-editor'
import { DrawingHistory } from '../core/engine/drawing-history'
import { ChartInput } from '../core/engine/input/chart-input'
import { PaneManager } from '../core/engine/pane-manager'
import { Plot } from '../core/engine/plot'
import { ViewportMotion } from '../core/engine/viewport-motion'
import { makeBars } from './fixtures'
import type { FastFinancialChartProps } from '../types'

const WIDTH = 900
const HEIGHT = 600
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
  getBoundingClientRect = () => ({ left: 0, top: 0 })
  setPointerCapture = () => undefined
}

let page: EventTarget
let frames: Map<number, (now: number) => void>

/** Closed after every test: an open chart keeps the keyboard of the page. */
const open = new Set<ChartInput>()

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

/** The input of a chart, with everything it needs but the canvases. */
const createChart = (props: Partial<FastFinancialChartProps> = {}) => {
  const bars = makeBars(300)
  const allProps = { series: [{ id: 'A', bars }], timeframe: '1m', ...props }
  const store = new ChartStore({
    props: allProps as ConstructorParameters<typeof ChartStore>[0]['props'],
  })
  const host = {
    store,
    props: () => allProps as FastFinancialChartProps,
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
  store.subscribe({ onDrawingsChange: (all) => history.record(all) })
  const canvas = new FakeElement()
  const input = new ChartInput({
    host,
    plot,
    motion,
    history,
    editor: new DrawingEditor(
      host,
      plot,
      createDefaultDrawingRegistry(),
      history,
    ),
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
  const click = (x: number, y: number): void => {
    send('pointermove', x, y)
    send('pointerdown', x, y)
    send('pointerup', x, y)
  }
  canvas.dispatchEvent(new Event('pointerenter'))

  return {
    store,
    plot,
    history,
    input,
    click,
    move: (x: number, y: number) => send('pointermove', x, y),
    drag: (from: [number, number], to: [number, number]) => {
      send('pointerdown', ...from)
      send('pointermove', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2)
      send('pointermove', ...to)
      send('pointerup', ...to)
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
  }
}

const HLINE = {
  id: 'h',
  type: 'hline',
  ts: 0,
  price: 200,
  color: '#fff',
  lineWidth: 1,
  visible: true,
} as const

describe('dragging the chart', () => {
  test('moves it pixel for pixel, at the same zoom', () => {
    const chart = createChart()
    const start = { ...chart.view() }
    chart.drag([200, 200], [200 + chart.plot.width / 10, 200])
    const bars = viewportSpan(start) / 10
    expect(chart.view().startIndex).toBeCloseTo(start.startIndex - bars, 6)
    expect(viewportSpan(chart.view())).toBeCloseTo(viewportSpan(start), 6)
  })

  test('ends at the first bar and does not zoom in there', () => {
    const chart = createChart()
    const span = viewportSpan(chart.view())
    chart.drag([100, 200], [60_000, 200])
    expect(chart.view().startIndex).toBe(0)
    expect(viewportSpan(chart.view())).toBeCloseTo(span, 6)

    chart.wheel(400, 200, { deltaX: -5000 })
    expect(viewportSpan(chart.view())).toBeCloseTo(span, 6)
  })

  test('the price axis can be stretched with a magnet crosshair', () => {
    const chart = createChart({ crosshairConfig: { mode: 'magnet' } })
    chart.drag([WIDTH - 10, 200], [WIDTH - 10, 300])
    const range = chart.plot.draggedRange
    expect(range && range.max - range.min).toBeCloseTo(210 * Math.E, 6)
  })
})

describe('drawings of many points', () => {
  test('a double click ends one and leaves the chart where it is', () => {
    const chart = createChart()
    chart.store.setViewport({ startIndex: 50, endIndex: 149 })
    chart.store.setActiveTool('polyline')
    chart.click(100, 100)
    chart.click(200, 300)
    chart.click(300, 200)
    chart.click(300, 200)

    expect(chart.view()).toEqual({ startIndex: 50, endIndex: 149 })
    const [drawing] = chart.drawings()
    const { points } = drawing as { points: Array<unknown> }
    expect(points.length).toBeGreaterThan(2)
    // It is finished: the pointer does not take a point along any more.
    chart.store.setActiveTool(null)
    chart.move(600, 400)
    expect(chart.drawings()).toEqual([drawing])
  })

  test('go on after the price axis was dragged in between', () => {
    const chart = createChart({ activeTool: 'polyline' })
    chart.click(100, 100)
    chart.click(200, 300)
    chart.drag([WIDTH - 10, 200], [WIDTH - 10, 260])
    chart.click(400, 200)
    chart.click(500, 260)
    expect(chart.drawings().length).toBe(1)
  })

  test('Escape drops one, and undo is back in business', () => {
    const chart = createChart({ activeTool: 'polyline' })
    chart.click(100, 100)
    chart.click(200, 300)
    chart.press('Escape')
    expect(chart.drawings()).toEqual([])

    chart.store.setDrawings([HLINE])
    chart.history.undo()
    expect(chart.drawings()).toEqual([])
    chart.history.redo()
    expect(chart.drawings()).toEqual([HLINE])
  })
})

describe('keys', () => {
  test('a letter works on the selected drawing, with Cmd it is the browser’s', () => {
    const chart = createChart({ drawings: [HLINE] })
    chart.store.setSelectedDrawingId('h')
    chart.press('l', { metaKey: true })
    chart.press('h', { ctrlKey: true })
    expect(chart.drawings()).toEqual([HLINE])

    chart.press('l')
    chart.press('h')
    expect(chart.drawings()).toEqual([{ ...HLINE, locked: true, visible: false }])

    expect(chart.press('z', { metaKey: true }).defaultPrevented).toBe(true)
    expect(chart.drawings()).toEqual([{ ...HLINE, locked: true }])
    chart.press('z', { metaKey: true, shiftKey: true })
    expect(chart.drawings()).toEqual([{ ...HLINE, locked: true, visible: false }])
  })

  test('nothing is heard any more once the chart is gone', () => {
    const chart = createChart({ drawings: [HLINE] })
    chart.store.setSelectedDrawingId('h')
    chart.input.dispose()
    chart.press('Delete')
    chart.click(100, 100)
    expect(chart.drawings()).toEqual([HLINE])
    expect(chart.store.getStateRef().selectedDrawingId).toBe('h')
  })
})
