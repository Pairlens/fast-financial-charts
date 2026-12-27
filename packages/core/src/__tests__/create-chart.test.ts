import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { createChart } from '../core/chart'
import { FakeElement, openFakePage } from './fake-page'
import { makeBars } from './fixtures'
import type { Chart, ChartOptions, DrawingObject } from '../types'

let page: ReturnType<typeof openFakePage>
const open = new Set<Chart>()

beforeEach(() => {
  page = openFakePage()
})

afterEach(() => {
  for (const chart of open) chart.destroy()
  open.clear()
  FakeElement.hasWebGL = true
  page.close()
})

const bars = makeBars(200)
const last = bars[199]

const setUp = (some: Partial<ChartOptions> = {}) => {
  const host = page.host()
  const options: ChartOptions = {
    series: [{ id: 'BTC', bars }],
    timeframe: '1m',
    performance: { indicatorWorker: false },
    ...some,
  }
  const chart = createChart(host as unknown as HTMLElement, options)
  open.add(chart)
  page.frame()
  const pointer = (type: string, x: number, y: number): void => {
    const canvas = host.children[0].children.find(
      ({ dataset }) => dataset.chartLayer === 'crosshair',
    )
    canvas?.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), {
        clientX: x,
        clientY: y,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    )
  }
  return { host, chart, options, pointer }
}

const line = (id: string): DrawingObject => ({
  id,
  type: 'line',
  points: [
    { ts: bars[10].ts, price: 101 },
    { ts: bars[20].ts, price: 103 },
  ],
  color: '#ffffff',
  lineWidth: 1,
  visible: true,
})

describe('a chart comes and goes', () => {
  test('makes its own canvases and takes them along', () => {
    const { host, chart } = setUp()
    expect(host.children).toHaveLength(1)

    chart.destroy()
    expect(host.children).toHaveLength(0)
    // A second time is no trouble.
    chart.destroy()
  })

  test('nothing is left in the page where it cannot be drawn', () => {
    FakeElement.hasWebGL = false
    const host = page.host()
    expect(() =>
      createChart(host as unknown as HTMLElement, {
        series: [],
        timeframe: '1m',
      }),
    ).toThrow('WebGL2')
    expect(host.children).toHaveLength(0)
  })

  test('prices that come in after the end find nothing', () => {
    const { chart } = setUp({ chartType: 'line' })
    const { applyTick, getSnapshot, state } = chart
    chart.destroy()

    applyTick({ seriesId: 'BTC', ts: last.ts, price: 1 })
    expect(chart.data()).toEqual([])
    expect(chart.priceToCoordinate(100)).toBeNull()
    expect(chart.executeCommand({ type: 'undo' }).ok).toBe(false)
    // How it was, for whoever saves that at the end.
    expect(getSnapshot().chartType).toBe('line')
    expect(state.get().chartType).toBe('line')
  })
})

describe('getSnapshot', () => {
  test('is plain, also when the page makes the worker', () => {
    const { chart } = setUp({
      performance: {
        indicatorWorker: () => {
          throw new Error('not here')
        },
      },
    })
    const snapshot = chart.getSnapshot()
    expect(structuredClone(snapshot)).toEqual(snapshot)
    expect(snapshot.performance.indicatorWorker).toBe(true)
  })
})

describe('setOptions', () => {
  test('changes what is given and leaves the rest', () => {
    const { chart } = setUp({ chartType: 'line', compareMode: 'price' })
    chart.setOptions({ chartType: 'area' })
    expect(chart.getSnapshot()).toMatchObject({
      chartType: 'area',
      compareMode: 'price',
    })
  })

  test('undefined is the default again', () => {
    const { chart } = setUp({
      chartType: 'line',
      priceScale: { mode: 'logarithmic' },
      theme: { background: '#123456' },
    })
    chart.setOptions({
      chartType: undefined,
      priceScale: undefined,
      theme: undefined,
    })
    const snapshot = chart.getSnapshot()
    expect(snapshot.chartType).toBe('candles')
    expect(snapshot.priceScaleMode).toBe('normal')
    expect(snapshot.theme.background).not.toBe('#123456')
  })

  test('shows what it says, also when the chart has moved on by itself', () => {
    const { chart } = setUp({ drawings: [] })
    chart.executeCommand({ type: 'addDrawing', payload: line('mine') })
    chart.setOptions({ drawings: [] })
    expect(chart.getSnapshot().drawings).toEqual([])
  })

  test('the same bars keep the prices that came in since', () => {
    const { chart } = setUp()
    chart.applyTick({ seriesId: 'BTC', ts: last.ts + 1_000, price: 500 })

    chart.setOptions({ series: [{ id: 'BTC', bars, color: '#ff0000' }] })
    expect(chart.dataByIndex(199)?.close).toBe(500)

    chart.setOptions({ series: [{ id: 'BTC', bars: bars.slice() }] })
    expect(chart.dataByIndex(199)?.close).toBe(last.close)
  })

  test('a list the host has added to is a new one', () => {
    const own = bars.slice(0, 100)
    const { chart } = setUp({ series: [{ id: 'BTC', bars: own }] })
    own.push(bars[100])
    chart.setOptions({ series: [{ id: 'BTC', bars: own }] })
    expect(chart.data()).toHaveLength(101)
  })

  test('setSeries always takes the bars it is given', () => {
    const { chart } = setUp()
    chart.applyTick({ seriesId: 'BTC', ts: last.ts + 1_000, price: 500 })
    chart.setSeries({ series: [{ id: 'BTC', bars }] })
    expect(chart.dataByIndex(199)?.close).toBe(last.close)
  })

  test('indicators without an id keep theirs, and so their values', () => {
    const ema = (period: number) => ({
      type: 'EMA' as const,
      seriesId: 'BTC',
      params: { period },
    })
    const { chart } = setUp({ indicators: [ema(20)] })
    const [{ id }] = chart.getSnapshot().indicators
    chart.setOptions({ indicators: [ema(50)] })
    const { indicators } = chart.getSnapshot()
    expect(indicators).toHaveLength(1)
    expect(indicators[0]).toMatchObject({ id, params: { period: 50 } })
  })

  test('custom series come, change and go', () => {
    const type = 'custom:dots' as const
    const { chart } = setUp({
      plugins: { customSeries: [{ type, renderer: () => undefined }] },
      customSeries: [{ id: 'a', type, bars: [] }],
    })
    chart.setOptions({
      customSeries: [
        { id: 'a', type, bars: [{ ts: last.ts }] },
        { id: 'b', type, bars: [] },
      ],
    })
    const barsOf = () =>
      chart.listCustomSeries().map(({ id, barCount }) => [id, barCount])
    expect(barsOf()).toEqual([
      ['a', 1],
      ['b', 0],
    ])
    chart.setOptions({ customSeries: undefined })
    expect(barsOf()).toEqual([])
  })

  test('a chart without bars waits for them with the window it was given', () => {
    const { chart } = setUp({
      series: [{ id: 'BTC', bars: [] }],
      viewport: { startIndex: 20, endIndex: 59 },
    })
    chart.setOptions({ series: [{ id: 'BTC', bars }] })
    expect(chart.getSnapshot().viewport).toEqual({
      startIndex: 20,
      endIndex: 59,
    })
  })

  test('undo does not bring back the drawings of another symbol', () => {
    const { chart } = setUp({ drawings: [line('btc')] })
    chart.setOptions({
      series: [{ id: 'ETH', bars }],
      drawings: [line('eth')],
    })
    chart.executeCommand({ type: 'undo' })
    expect(chart.getSnapshot().drawings.map(({ id }) => id)).toEqual(['eth'])
  })
})

describe('what the host hears', () => {
  test('of a change it did not make, and not of its own', () => {
    const told: Array<string> = []
    const { chart } = setUp({
      onDrawingsChange: (next) => told.push(`drawings ${next.length}`),
      onIndicatorsChange: (next) => told.push(`indicators ${next.length}`),
      onActiveToolChange: (tool) => told.push(`tool ${tool}`),
      onViewportChange: ({ startIndex }) => told.push(`from ${startIndex}`),
    })

    chart.setOptions({
      drawings: [line('a')],
      indicators: [{ id: 'e', type: 'EMA', seriesId: 'BTC' }],
      activeTool: 'line',
      viewport: { startIndex: 10, endIndex: 69 },
    })
    expect(told).toEqual([])

    chart.executeCommand({ type: 'addDrawing', payload: line('b') })
    chart.executeCommand({
      type: 'addIndicator',
      payload: { type: 'RSI', seriesId: 'BTC' },
    })
    chart.executeCommand({ type: 'setActiveTool', payload: { tool: null } })
    chart.executeCommand({
      type: 'setViewport',
      payload: { startIndex: 30, endIndex: 89 },
    })
    expect(told).toEqual(['drawings 2', 'indicators 2', 'tool null', 'from 30'])
  })

  test('of a window that came out different than it was asked for', () => {
    const told: Array<unknown> = []
    const { chart } = setUp({
      timeScale: { fixRightEdge: true },
      onViewportChange: (viewport) => told.push(viewport),
    })
    chart.setOptions({ viewport: { startIndex: 180, endIndex: 239 } })
    expect(told).toEqual([chart.getSnapshot().viewport])
  })

  test('of a window and of what is in it only when they are others', () => {
    const windows: Array<unknown> = []
    const ranges: Array<unknown> = []
    const { chart } = setUp({
      onViewportChange: (viewport) => windows.push(viewport),
      onVisibleTimeRangeChange: ({ to }) => ranges.push(to),
    })
    chart.setOptions({ viewport: { startIndex: 100, endIndex: 150 } })
    windows.length = 0
    ranges.length = 0

    // A page that makes its bars anew each time it renders.
    const again = () => bars.map((bar) => ({ ...bar }))
    chart.setOptions({ series: [{ id: 'BTC', bars: again() }] })
    expect(windows).toEqual([])
    expect(ranges).toEqual([])

    const later = again().map((bar) => ({ ...bar, ts: bar.ts + 60_000 }))
    chart.setOptions({ series: [{ id: 'BTC', bars: later }] })
    expect(windows).toEqual([])
    expect(ranges).toEqual([bars[151].ts])
  })

  describe('and hears them back', () => {
    const draw = () => {
      const told: Array<Array<DrawingObject>> = []
      const { chart, options } = setUp({
        drawings: [],
        onDrawingsChange: (next) => told.push(next),
      })
      for (const id of ['a', 'b', 'c']) {
        chart.executeCommand({ type: 'addDrawing', payload: line(id) })
      }
      return {
        told,
        chart,
        render: (drawings: Array<DrawingObject>) =>
          chart.sync({ ...options, drawings }),
        ids: () => chart.getSnapshot().drawings.map(({ id }) => id),
      }
    }

    test('late, from a component, without pulling the chart back', () => {
      const { told, render, ids } = draw()
      render(told[1])
      expect(ids()).toEqual(['a', 'b', 'c'])
      render(told[2])

      // Once it has caught up, an older list is a wish: undo, for example.
      render(told[0])
      expect(ids()).toEqual(['a'])
    })

    test('from setOptions, which always means it', () => {
      const { told, chart, ids } = draw()
      chart.setOptions({ drawings: told[1] })
      expect(ids()).toEqual(['a', 'b'])
    })
  })

  test('of the last callback it gave', () => {
    const told: Array<string> = []
    const { chart } = setUp({ onDrawingsChange: () => told.push('first') })
    chart.setOptions({ onDrawingsChange: () => told.push('second') })
    chart.executeCommand({ type: 'addDrawing', payload: line('a') })
    expect(told).toEqual(['second'])
  })
})

describe('sync', () => {
  test('finds what is new in all the options of a component', () => {
    const { chart, options } = setUp({ chartType: 'area' })
    const written = () => ({ ...options, drawings: [line('a')] })
    chart.sync(written())
    chart.executeCommand({ type: 'addDrawing', payload: line('b') })
    chart.executeCommand({
      type: 'setChartType',
      payload: { chartType: 'line' },
    })

    // Rendered again, and it says what it said before.
    chart.sync(written())
    expect(chart.getSnapshot().drawings).toHaveLength(2)
    expect(chart.getSnapshot().chartType).toBe('line')

    // One it does not have any more is the default again.
    const { chartType: _, ...rest } = written()
    chart.sync(rest)
    expect(chart.getSnapshot().chartType).toBe('candles')
    expect(chart.getSnapshot().drawings).toHaveLength(2)
  })

  test('leaves alone what setOptions has changed', () => {
    const { chart, options } = setUp()
    chart.setOptions({ activeTool: 'line' })
    chart.sync({ ...options })
    expect(chart.getSnapshot().activeTool).toBe('line')
  })
})

describe('chart.state', () => {
  test('is one object until something on the chart changes', () => {
    const { chart } = setUp({ snapshotThrottleMs: 0 })
    let calls = 0
    chart.state.subscribe(() => (calls += 1))
    const before = chart.state.get()

    chart.applyTick({ seriesId: 'BTC', ts: last.ts + 1_000, price: 500 })
    page.frame()
    expect(calls).toBe(0)
    expect(chart.state.get()).toBe(before)

    chart.setOptions({ chartType: 'line' })
    page.frame()
    expect(calls).toBe(1)
    const after = chart.state.get()
    expect(after.chartType).toBe('line')
    // The parts that did not change are the ones they were.
    expect(after.viewport).toBe(before.viewport)
    expect(after.indicators).toBe(before.indicators)
  })

  test('without anybody listening it is asked for each time', () => {
    const { chart } = setUp()
    expect(chart.state.get()).toBe(chart.state.get())
    chart.setOptions({ chartType: 'line' })
    expect(chart.state.get().chartType).toBe('line')
  })
})

describe('chart.hud', () => {
  test('tells once per frame and only of another bar', () => {
    const { chart, pointer } = setUp()
    let calls = 0
    chart.hud.subscribe(() => (calls += 1))
    expect(chart.hud.get().hoveredBar).toBeNull()

    pointer('pointerenter', 100, 100)
    pointer('pointermove', 100, 100)
    pointer('pointermove', 200, 100)
    expect(calls).toBe(0)
    page.frame()
    expect(calls).toBe(1)
    const { hoveredBar } = chart.hud.get()
    expect(hoveredBar).not.toBeNull()

    pointer('pointermove', 200, 120)
    page.frame()
    expect(calls).toBe(1)
  })

  test('goes along with the price of the bar it is on', () => {
    const { chart, pointer } = setUp({
      viewport: { startIndex: 190, endIndex: 199 },
    })
    chart.hud.subscribe(() => undefined)
    pointer('pointerenter', 690, 100)
    pointer('pointermove', 690, 100)
    page.frame()
    expect(chart.hud.get().hoveredBar?.ts).toBe(last.ts)

    chart.applyTick({ seriesId: 'BTC', ts: last.ts + 1_000, price: 500 })
    page.frame()
    expect(chart.hud.get().hoveredBar?.close).toBe(500)
  })

  test('forgets the bar of the symbol before', () => {
    const { chart, pointer } = setUp()
    pointer('pointerenter', 200, 100)
    pointer('pointermove', 200, 100)
    expect(chart.hud.get().hoveredBar).not.toBeNull()
    chart.setOptions({ series: [{ id: 'ETH', bars }] })
    expect(chart.hud.get().hoveredBar).toBeNull()
  })
})
