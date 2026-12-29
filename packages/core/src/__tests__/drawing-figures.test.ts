import { describe, expect, test } from 'bun:test'

import { BUILT_IN_TOOLS } from '../core/drawings/built-in'
import { createDrawing } from '../core/drawings/create'
import { paintHandles } from '../core/drawings/paint'
import { flattenPath } from '../core/drawings/path'
import { createDefaultDrawingRegistry } from '../core/drawings/registry'
import { measureAnywhere, placeTag } from '../core/drawings/tag-layout'
import { createDrawingWriter } from '../core/drawings/writer'
import { makeBars } from './fixtures'
import type { BuiltInTool } from '../core/drawings/built-in'
import type { DrawingFigure, FigureView } from '../core/drawings/figure'
import type { DrawingObject, DrawingPoint, LocaleConfig } from '../types'

const bars = makeBars(120)
const registry = createDefaultDrawingRegistry()

/** Ten pixels a bar and four a dollar, 200 dollars at the top. */
const toX = (ts: number): number => ((ts - bars[0].ts) / 60_000) * 10
const toY = (price: number): number => (200 - price) * 4
const toPoint = (x: number, y: number): DrawingPoint => ({
  ts: bars[0].ts + (x / 10) * 60_000,
  price: 200 - y / 4,
})

const viewOf = (
  localization?: LocaleConfig,
  isSelected = false,
): FigureView => ({
  bars,
  width: 1200,
  height: 600,
  toX,
  toY,
  isSelected,
  writer: createDrawingWriter({ bars, localization, pricePrecision: 2 }),
})

const figureOf = (
  drawing: DrawingObject,
  localization?: LocaleConfig,
  isSelected = false,
): DrawingFigure => {
  const figure = registry.figureOf(drawing, viewOf(localization, isSelected))
  if (!figure) throw new Error(`A ${drawing.type} says nothing`)
  return figure
}

const PLACES = [
  [100, 300],
  [300, 150],
  [420, 260],
  [560, 90],
  [700, 240],
  [820, 120],
  [960, 220],
] as const

const TOOLS = Object.entries(BUILT_IN_TOOLS).map(
  ([type, { points }]) => [type as BuiltInTool, points] as const,
)

const sampleOf = (type: BuiltInTool, more = {}): DrawingObject => {
  const { points } = BUILT_IN_TOOLS[type]
  return createDrawing(
    type,
    PLACES.slice(0, points > 0 ? points : 6).map(([x, y]) => toPoint(x, y)),
    more,
  )
}

const textsOf = ({ tags }: DrawingFigure): Array<string> =>
  tags.flatMap(({ lines }) =>
    lines.map((line) => line.map(({ text }) => text).join(' ')),
  )

describe('every tool', () => {
  test.each(TOOLS)('%s: is drawn, and only where there is something', (type) => {
    const figure = figureOf(sampleOf(type, { content: 'Hello' }), undefined, true)
    const isThere = figure.lines.length > 0 || figure.tags.length > 0
    expect(isThere).toBe(true)
    const places = [
      ...figure.lines.flatMap(({ path }) => flattenPath(path).flat()),
      ...figure.fills.flatMap(({ path }) => flattenPath(path).flat()),
      ...figure.handles,
      ...figure.tags,
    ]
    for (const { x, y } of places) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
    }
    const names = figure.handles.map(({ id }) => id)
    expect(new Set(names).size).toBe(names.length)
  })

  test.each(TOOLS)('%s: a handle goes where it is taken', (type) => {
    const drawing = sampleOf(type)
    const definition = registry.get(type)
    for (const handle of figureOf(drawing, undefined, true).handles) {
      // It only says how wide: it slides along the edge it stands on.
      if (type === 'rotated-rectangle' && handle.id === 'p2') continue
      const goal = {
        x: handle.moves === 'price' ? handle.x : handle.x + 20,
        y: handle.moves === 'time' ? handle.y : handle.y - 8,
      }
      const resized = definition?.onHandleResize?.(
        drawing,
        handle.id,
        toPoint(goal.x, goal.y),
        { toX, toY, toPoint },
      )
      const after = figureOf(resized as DrawingObject, undefined, true)
      const moved = after.handles.find(({ id }) => id === handle.id)
      if (!moved) throw new Error(`${handle.id} is gone`)
      if (handle.moves !== 'time') expect(moved.y).toBeCloseTo(goal.y, 3)
      if (handle.moves !== 'price') expect(moved.x).toBeCloseTo(goal.x, 3)
    }
  })

  test.each(TOOLS)('%s: with all points in one place it does not fail', (type) => {
    const { points } = BUILT_IN_TOOLS[type]
    const at = toPoint(300, 300)
    const count = points > 0 ? points : 1
    expect(() =>
      figureOf(createDrawing(type, Array(count).fill(at)), undefined, true),
    ).not.toThrow()
  })

  test.each(TOOLS)('%s: is written the way of the host', (type) => {
    const texts = textsOf(
      figureOf(sampleOf(type, { content: 'Hello' }), {
        priceFormatter: (price) => `<${Math.round(price)}>`,
      }),
    )
    // Whatever names a price has to go through it. Points have two decimals.
    for (const text of texts) expect(text).not.toMatch(/\d{2,}\.\d{2}(?!%)/)
  })
})

describe('what a line looks like', () => {
  test('both sides of a channel go on, when it is told to', () => {
    const farthest = (extend?: 'right') => {
      const { lines } = figureOf(sampleOf('channel', { extend }))
      return lines
        .map(({ path }) => flattenPath(path).flat().map(({ x }) => x))
        .filter((xs) => Math.max(...xs) > 1200).length
    }
    expect(farthest()).toBe(0)
    expect(farthest('right')).toBe(2)
  })

  test('solid is solid, for a level too', () => {
    const [solid] = figureOf(sampleOf('hline', { lineStyle: 'solid' })).lines
    const [dashed] = figureOf(sampleOf('hline', { lineStyle: 'dashed' })).lines
    expect(solid.dash).toBe('solid')
    expect(dashed.dash).toBe('dashed')
  })

  test('a level has its price on the axis, and its name on the line', () => {
    const figure = figureOf(sampleOf('hline', { label: 'Support' }))
    expect(figure.prices).toEqual([{ price: 125 }])
    expect(textsOf(figure)).toEqual(['Support'])
    expect(textsOf(figureOf(sampleOf('hline')))).toEqual([])
  })

  test('an angle is the one between the line and the level', () => {
    const angle = (x: number, y: number): string =>
      textsOf(
        figureOf(
          createDrawing('trend-angle', [toPoint(500, 300), toPoint(x, y)]),
        ),
      )[0]
    expect(angle(600, 200)).toBe('45°')
    expect(angle(600, 400)).toBe('45°')
    expect(angle(400, 200)).toBe('45°')
    expect(angle(400, 400)).toBe('45°')
    expect(angle(600, 300)).toBe('0°')
  })
})

describe('the levels', () => {
  const pricesAt = (more: Record<string, unknown>): Record<string, string> =>
    Object.fromEntries(
      textsOf(
        figureOf(
          createDrawing(
            'fibonacci',
            [
              { ts: bars[10].ts, price: 100 },
              { ts: bars[40].ts, price: 150 },
            ],
            more,
          ),
        ),
      ).map((text) => text.split(' ') as [string, string]),
    )

  test('0 is where the move ended, and 1 where it began', () => {
    const levels = pricesAt({})
    expect(levels['0']).toBe('150.00')
    expect(levels['1']).toBe('100.00')
    expect(levels['0.5']).toBe('125.00')
  })

  test('a drawing from before 3.1 keeps its numbers', () => {
    const levels = pricesAt({ zeroAt: undefined })
    expect(levels['0']).toBe('100.00')
    expect(levels['1']).toBe('150.00')
  })

  test('and its lines still reach the candles of today', () => {
    const farthest = (more: Record<string, unknown>): number =>
      Math.max(
        ...figureOf(sampleOf('fibonacci', more)).lines.flatMap(({ path }) =>
          flattenPath(path).flatMap((points) => points.map(({ x }) => x)),
        ),
      )
    expect(farthest({ extend: undefined })).toBe(farthest({ extend: 'right' }))
    expect(farthest({ extend: 'none' })).toBeLessThan(
      farthest({ extend: 'right' }),
    )
  })

  test('waves of a drawing from before 3.1 keep theirs too', () => {
    const now = textsOf(figureOf(sampleOf('elliott-wave')))
    expect(now).toEqual(['1', '2', '3', '4', '5'])
    const old = textsOf(
      figureOf(sampleOf('elliott-wave', { hasStart: undefined })),
    )
    expect(old[0]).toBe('1')
    expect(old).toHaveLength(6)
  })
})

describe('what is written', () => {
  test('a tiny price keeps the digits that say something', () => {
    const tiny = createDrawing('fibonacci', [
      { ts: bars[10].ts, price: 0.00001234 },
      { ts: bars[40].ts, price: 0.00002345 },
    ])
    const figure = registry.figureOf(tiny, {
      ...viewOf(),
      writer: createDrawingWriter({ bars }),
    })
    const texts = textsOf(figure as DrawingFigure).join(' ')
    expect(texts).toContain('0.00001234')
    expect(texts).not.toMatch(/ 0\.00( |$)/)
  })

  test('a distance is as exact as the prices it lies between', () => {
    // As a host may do it: small numbers get more digits than large ones.
    const priceFormatter = (value: number): string =>
      value >= 1000 ? value.toFixed(2) : `${value.toFixed(4)} USD`
    const { distance } = createDrawingWriter({ localization: { priceFormatter } })
    expect(distance(48_412, 49_294)).toBe('882.00 USD')
    expect(distance(48_412, 50_412)).toBe('2000.00')
    expect(distance(1.5, 1.75)).toBe('0.2500 USD')
  })

  test('the words come in the language of the host', () => {
    const texts = textsOf(
      figureOf(sampleOf('measure'), {
        drawingWords: { bars: (count) => `${count} velas` },
      }),
    )
    expect(texts.join(' ')).toContain('20 velas')
  })

  test('long and short say what is won and what is lost', () => {
    const texts = textsOf(
      figureOf(
        createDrawing(
          'long-position',
          [
            { ts: bars[100].ts, price: 150 },
            { ts: bars[118].ts, price: 180 },
          ],
          { stop: 140 },
        ),
      ),
    ).join(' ')
    expect(texts).toContain('20.00%')
    expect(texts).toContain('6.67%')
    expect(texts).toContain('3.0 to 1')
  })
})

describe('createDrawing', () => {
  test('makes what a new one looks like, and takes changes', () => {
    const star = createDrawing('path', [toPoint(0, 0), toPoint(100, 100)], {
      preset: 'star',
      color: '#123456',
    })
    expect(star).toMatchObject({
      type: 'path',
      preset: 'star',
      color: '#123456',
      visible: true,
    })
    expect(star.id).toMatch(/^draw_/)
    expect(() => createDrawing('line', [])).toThrow('needs a point')
  })
})

describe('the names of levels', () => {
  const fonts = { numbers: 'mono', words: 'sans' }
  const placedOf = (figure: DrawingFigure) =>
    figure.tags.map((tag) => placeTag(tag, fonts, measureAnywhere).box)
  const at = (from: number, to: number, type: BuiltInTool = 'fibonacci') =>
    placedOf(
      figureOf(
        createDrawing(type, [toPoint(from, 300), toPoint(to, 100)], {
          extend: 'none',
        }),
      ),
    )

  test('stand behind the right end while there is room', () => {
    for (const { x } of at(300, 700)) expect(x).toBe(706)
  })

  test.each([1180, 1400])('stay in the plot with that end at %d', (end) => {
    const boxes = at(300, end)
    expect(boxes.length).toBe(7)
    for (const { x, width } of boxes) expect(x + width).toBe(1198)
  })

  test('go when nothing of the level is in view', () => {
    for (const { x } of at(1210, 1500)) expect(x).toBe(1506)
  })

  test('a Gann box keeps its own in the plot as well', () => {
    for (const { x, width } of at(300, 1190, 'gann-box')) {
      expect(x + width).toBe(1198)
    }
  })
})

test('a handle is larger for a finger', () => {
  const radiusAt = (size?: number): number => {
    let radius = 0
    const ctx = {
      setLineDash: () => {},
      beginPath: () => {},
      fill: () => {},
      stroke: () => {},
      arc: (_x: number, _y: number, to: number) => {
        radius = to
      },
    } as unknown as CanvasRenderingContext2D
    paintHandles(
      ctx,
      [{ id: 'p0', x: 0, y: 0 }],
      { ground: '#000', hue: '#fff', line: '#fff' },
      null,
      size,
    )
    return radius
  }
  expect(radiusAt(1.6)).toBeCloseTo(radiusAt() * 1.6)
})
