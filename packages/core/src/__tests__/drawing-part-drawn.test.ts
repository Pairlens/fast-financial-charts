import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { createChart } from '../core/chart'
import { BUILT_IN_TOOLS } from '../core/drawings/built-in'
import { createDrawing } from '../core/drawings/create'
import { partOfFigure, partOfPath } from '../core/drawings/part-drawn'
import { apart, flattenPath, lineThrough } from '../core/drawings/path'
import { createDefaultDrawingRegistry } from '../core/drawings/registry'
import { createDrawingWriter } from '../core/drawings/writer'
import { DrawnParts } from '../core/engine/drawn-parts'
import { openFakePage } from './fake-page'
import { makeBars } from './fixtures'
import type { BuiltInTool } from '../core/drawings/built-in'
import type { DrawingFigure } from '../core/drawings/figure'
import type { Chart, DrawingObject, DrawingPoint } from '../types'

const bars = makeBars(120)
const registry = createDefaultDrawingRegistry()
const plot = { x: 0, y: 0, width: 1200, height: 600 }
const fonts = { numbers: 'mono', words: 'sans' }

const toPoint = (x: number, y: number): DrawingPoint => ({
  ts: bars[0].ts + (x / 10) * 60_000,
  price: 200 - y / 4,
})

const PLACES = [
  [100, 300],
  [300, 150],
  [420, 260],
  [560, 90],
  [700, 240],
  [820, 120],
  [960, 220],
] as const

const figureOf = (type: BuiltInTool, more = {}): DrawingFigure => {
  const { points } = BUILT_IN_TOOLS[type]
  const drawing = createDrawing(
    type,
    PLACES.slice(0, points > 0 ? points : 6).map(([x, y]) => toPoint(x, y)),
    { content: 'Hello', ...more },
  )
  const figure = registry.figureOf(drawing, {
    bars,
    width: plot.width,
    height: plot.height,
    toX: (ts) => ((ts - bars[0].ts) / 60_000) * 10,
    toY: (price) => (200 - price) * 4,
    isSelected: false,
    writer: createDrawingWriter({ bars, pricePrecision: 2 }),
  })
  if (!figure) throw new Error(`A ${type} says nothing`)
  return figure
}

const part = (figure: DrawingFigure, share: number) =>
  partOfFigure(figure, share, plot, fonts)

const inkOf = ({ lines, tags }: DrawingFigure): number =>
  lines
    .flatMap(({ path }) => flattenPath(path))
    .flatMap((row) => row.slice(1).map((to, index) => apart(row[index], to)))
    .reduce((sum, length) => sum + length, 0) +
  tags.flatMap(({ lines: rows }) => rows.flat()).join('').length

describe('a path that is still being drawn', () => {
  const across = lineThrough({ x: -500, y: 100 }, { x: 5000, y: 100 })

  test('the pen is where it can be seen, on a line that goes on for ever', () => {
    expect(partOfPath(across, 0, plot).pen).toEqual({ x: 0, y: 100 })
    expect(partOfPath(across, 0.5, plot).pen).toEqual({ x: 600, y: 100 })
    expect(partOfPath(across, 1, plot).pen).toEqual({ x: 1200, y: 100 })
  })

  test('its dashes begin where those of the whole line do', () => {
    expect(partOfPath(across, 0.5, plot).path[0]).toMatchObject({ x: -500 })
  })

  test('it goes round the corners', () => {
    const corner = lineThrough(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    )
    expect(partOfPath(corner, 0.75, plot)).toEqual({
      path: lineThrough({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }),
      pen: { x: 100, y: 50 },
    })
  })

  test('off the plot there is nothing to draw', () => {
    const away = lineThrough({ x: 0, y: 900 }, { x: 100, y: 900 })
    expect(partOfPath(away, 0.5, plot)).toEqual({ path: [], pen: null })
    expect(partOfPath(away, 1, plot).path).toEqual(away)
  })
})

describe('a drawing that is still being drawn', () => {
  test.each(Object.keys(BUILT_IN_TOOLS) as Array<BuiltInTool>)(
    '%s: from nothing to all of it, with the pen on the plot',
    (type) => {
      const figure = figureOf(type)
      expect(inkOf(part(figure, 0).figure)).toBe(0)

      let before = 0
      for (let step = 0; step <= 20; step += 1) {
        const { figure: now, pen } = part(figure, step / 20)
        const ink = inkOf(now)
        expect(ink).toBeGreaterThanOrEqual(before - 0.01)
        before = ink
        if (!pen) throw new Error('nobody holds the pen')
        expect(pen.x).toBeGreaterThanOrEqual(0)
        expect(pen.y).toBeGreaterThanOrEqual(0)
        expect(now.handles).toEqual([])
      }

      const whole = part(figure, 1).figure
      expect(whole.lines).toEqual(figure.lines)
      expect(whole.tags).toEqual(figure.tags)
      expect(whole.fills).toEqual(figure.fills)
      expect(whole.dots).toEqual(figure.dots)
      expect(whole.prices).toEqual(figure.prices)
    },
  )

  test('a Fibonacci begins with the move and not with a level', () => {
    const { figure, pen } = part(figureOf('fibonacci'), 0.3)
    expect(figure.lines).toHaveLength(1)
    expect(figure.lines[0].dash).toBe('helper')
    expect(pen?.x).toBeGreaterThan(100)
    expect(figure.tags).toEqual([])
  })

  test('a name is written before the line it stands on', () => {
    const line = figureOf('hline', { label: 'Support' })
    const early = part(line, 0.2)
    expect(early.figure.lines).toEqual([])
    expect(early.figure.tags[0].lines[0][0].text).toBe('Suppo')
    const late = part(line, 0.6)
    expect(late.figure.tags).toEqual(line.tags)
    expect(late.pen?.x).toBeGreaterThan(early.pen?.x ?? Infinity)
  })

  test('words come letter by letter, a price at once', () => {
    const textOf = (share: number): string =>
      part(figureOf('text'), share)
        .figure.tags.flatMap(({ lines }) => lines.flat())
        .map(({ text }) => text)
        .join('')
    expect([0, 0.2, 0.6, 1].map(textOf)).toEqual(['', 'H', 'Hel', 'Hello'])
  })

  test('the axis has its price when the line is there', () => {
    const line = figureOf('hline')
    expect(part(line, 0.9).figure.prices).toEqual([])
    expect(part(line, 1).figure.prices).toEqual(line.prices)
  })
})

describe('how much there is of each', () => {
  test('all of it, unless somebody said less', () => {
    const parts = new DrawnParts()
    parts.set('one', 0.4)
    expect([parts.of('one'), parts.of('two')]).toEqual([0.4, 1])
    parts.set('one', 1)
    expect(parts.isBusy).toBe(false)
  })

  test('a number that is none hides nothing', () => {
    const parts = new DrawnParts()
    parts.set('one', NaN)
    expect(parts.of('one')).toBe(1)
  })

  test('a screenshot has everything, and the pen goes on after it', () => {
    const parts = new DrawnParts()
    parts.set('one', 0.4)
    expect(parts.whole(() => parts.of('one'))).toBe(1)
    expect(() =>
      parts.whole(() => {
        throw new Error('no canvas')
      }),
    ).toThrow()
    expect(parts.of('one')).toBe(0.4)
  })
})

describe('showPartDrawn', () => {
  let page: ReturnType<typeof openFakePage>
  let chart: Chart

  const drawing: DrawingObject = {
    id: 'one',
    type: 'hline',
    price: bars[100].close,
    color: '#ffffff',
    lineWidth: 2,
    visible: true,
  }

  beforeEach(() => {
    page = openFakePage()
    chart = createChart(page.host() as unknown as HTMLElement, {
      series: [{ id: 'BTC', bars }],
      timeframe: '1m',
      performance: { indicatorWorker: false },
      drawings: [drawing],
    })
    page.frame()
  })
  afterEach(() => {
    chart.destroy()
    page.close()
  })

  const penAt = (id: string, share: number) => {
    const answer = chart.executeCommand({
      type: 'showPartDrawn',
      payload: { id, share },
    })
    page.frame()
    return (answer.result as { pen: { x: number; y: number } | null }).pen
  }

  test('says where the pen is, and changes no drawing', () => {
    const [start, half, end] = [0, 0.5, 1].map((share) => penAt('one', share))
    expect(start?.x).toBe(0)
    expect(half?.x).toBeGreaterThan(100)
    expect(end?.x).toBeGreaterThan(half?.x ?? Infinity)
    expect(half?.y).toBeCloseTo(chart.priceToCoordinate(drawing.price) ?? 0, 3)
    expect(chart.getSnapshot().drawings).toEqual([drawing])
    expect(chart.getSnapshot().canUndo).toBe(false)
  })

  test('of something that is not there, nobody holds a pen', () => {
    expect(penAt('nobody', 0.5)).toBeNull()
  })

  test('an indicator is drawn along its line', async () => {
    const { promise: computed, resolve } = Promise.withResolvers<void>()
    chart.subscribe(({ type }) => {
      if (type === 'indicatorComputeComplete') resolve()
    })
    // Before it is there, so that nobody sees it whole first.
    penAt('average', 0)
    chart.executeCommand({
      type: 'addIndicator',
      payload: {
        id: 'average',
        type: 'SMA',
        seriesId: 'BTC',
        params: { period: 5 },
      },
    })
    await computed
    const left = penAt('average', 0.2)
    const right = penAt('average', 0.9)
    expect(left?.x).toBeGreaterThan(0)
    expect(right?.x).toBeGreaterThan(left?.x ?? Infinity)
    expect(Number.isFinite(right?.y)).toBe(true)
  })
})
