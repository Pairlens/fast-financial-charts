import { describe, expect, test } from 'bun:test'

import { viewportSpan } from '../core/data/viewport-slicer'
import { WIDTH, createChart, useFakePage } from './fake-input'

useFakePage()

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
    chart.press('Enter')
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
