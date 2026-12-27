import { describe, expect, test } from 'bun:test'

import {
  createPriceProjection,
  isOnPlot,
} from '../core/data/price-projection'
import {
  computePriceRange,
  computePriceRangeForMode,
  expandRangeForMargins,
  valueToY,
} from '../core/data/scales'
import { toDrawingPoint, toXFromTs } from '../core/drawings/transforms'
import { zoomPriceRange } from '../core/engine/zoom-math'
import { createCustomIndicatorPresenter } from '../core/indicators/presenters/custom-series-presenter'
import { createDefaultIndicatorRegistry } from '../core/indicators/registry'
import {
  computeViewportUniforms,
  createValueScale,
} from '../core/render/webgl/shaders/viewport-uniforms'
import { DARK_THEME_TOKENS } from '../core/theme/tokens'
import { makeBars } from './fixtures'
import type { PriceFrame, PriceProjection } from '../core/data/price-projection'
import type { ChartBar, IndicatorPresenterContext } from '../types'
import type { PriceScaleMode } from '../types/viewport'

const HEIGHT = 400
const MODES: Array<PriceScaleMode> = [
  'normal',
  'logarithmic',
  'percentage',
  'indexedTo100',
]

const frameFor = (
  bars: Array<ChartBar>,
  mode: PriceScaleMode,
  inverted = false,
): PriceFrame => ({
  range: expandRangeForMargins(
    computePriceRangeForMode(bars, mode),
    { top: 0.1, bottom: 0.2 },
    inverted,
    mode,
  ),
  mode,
  basePrice: bars[0].close,
})

/** What the buffers and the vertex shaders do with a price (`valueToNdcY`). */
const shaderY = (price: number, frame: PriceFrame): number => {
  const values = createValueScale(frame.mode === 'logarithmic', 103)
  const { yScale, yOffset } = computeViewportUniforms(
    { startIndex: 0, endIndex: 9 },
    frame,
    values,
    800,
    HEIGHT,
  )
  const ndc = values.toValue(price) * yScale + yOffset
  return ((1 - ndc) / 2) * HEIGHT
}

describe('price projection', () => {
  const bars = makeBars(60)

  for (const mode of MODES) {
    for (const inverted of [false, true]) {
      test(`${mode}${inverted ? ', inverted' : ''}: a price is where the shaders draw it`, () => {
        const frame = frameFor(bars, mode, inverted)
        const projection = createPriceProjection(frame, HEIGHT)
        for (const price of [bars[0].low, bars[30].close, bars[59].high, 500]) {
          const y = projection.toY(price)
          expect(y).toBeCloseTo(shaderY(price, frame), 6)
          expect(projection.toPrice(y)).toBeCloseTo(price, 6)
        }
        const up = projection.toY(101) - projection.toY(100)
        expect(Math.sign(up)).toBe(inverted ? 1 : -1)
      })
    }
  }

  test('a price outside the range is outside the plot, not on its edge', () => {
    const projection = createPriceProjection(
      { range: { min: 100, max: 200 }, mode: 'normal', basePrice: 0 },
      HEIGHT,
    )
    expect(projection.toY(300)).toBe(-HEIGHT)
    expect(projection.toY(0)).toBe(HEIGHT * 2)
    expect(isOnPlot(projection.toY(300), projection)).toBe(false)
    expect(isOnPlot(projection.toY(150), projection)).toBe(true)
  })

  test('the axis reads the units of its scale', () => {
    const projection = createPriceProjection(
      { range: { min: -10, max: 10 }, mode: 'percentage', basePrice: 50 },
      HEIGHT,
    )
    expect(projection.scaleAt(0)).toBe(10)
    expect(projection.toScale(55)).toBeCloseTo(10, 9)
    expect(projection.toPrice(0)).toBeCloseTo(55, 9)
  })
})

describe('the range of prices nobody expects', () => {
  const scaled = (factor: number): Array<ChartBar> =>
    makeBars(40).map((bar) => ({
      ...bar,
      open: bar.open * factor,
      high: bar.high * factor,
      low: bar.low * factor,
      close: bar.close * factor,
    }))

  test('a token at 0.000000000001 uses the plot like one at 100', () => {
    for (const mode of MODES) {
      const usual = createPriceProjection(frameFor(scaled(1), mode), HEIGHT)
      const tiny = createPriceProjection(frameFor(scaled(1e-14), mode), HEIGHT)
      expect(tiny.toY(scaled(1e-14)[20].close)).toBeCloseTo(
        usual.toY(scaled(1)[20].close),
        3,
      )
    }
  })

  test('a price that never moved is in the middle of the plot', () => {
    const flat = makeBars(10).map((bar) => ({
      ...bar,
      open: 25,
      high: 25,
      low: 25,
      close: 25,
    }))
    for (const mode of MODES) {
      const projection = createPriceProjection(
        {
          range: computePriceRangeForMode(flat, mode),
          mode,
          basePrice: 25,
        },
        HEIGHT,
      )
      expect(Math.abs(projection.toY(25) - HEIGHT / 2)).toBeLessThan(2)
    }
  })
})

/** Records where a presenter puts its ink. */
const recordInk = () => {
  const ys: Array<number> = []
  const point = (_x: number, y: number): void => {
    ys.push(y)
  }
  const ctx = new Proxy(
    {},
    {
      get: (_target, name) =>
        name === 'moveTo' || name === 'lineTo'
          ? point
          : name === 'arc'
            ? point
            : name === 'measureText'
              ? () => ({ width: 10 })
              : () => {},
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D
  return { ctx, ys }
}

describe('overlay indicators', () => {
  const bars = makeBars(60)
  const registry = createDefaultIndicatorRegistry()

  test('a moving average is drawn on the scale of the chart', () => {
    for (const mode of MODES) {
      const projection = createPriceProjection(
        frameFor(bars, mode, true),
        HEIGHT,
      )
      const { ctx, ys } = recordInk()
      registry.get('SMA')!.presenter({
        ctx,
        width: 600,
        height: HEIGHT,
        viewport: { startIndex: 0, endIndex: 59 },
        bars,
        values: bars.map((bar) => ({ ts: bar.ts, value: bar.close })),
        indicator: {
          id: 'x',
          type: 'SMA',
          seriesId: 'A',
          params: {},
          pane: 'overlay',
          color: '#fff',
          visible: true,
        },
        compareMode: 'indexed',
        theme: DARK_THEME_TOKENS,
        priceToY: projection.toY,
      })
      expect(ys).toHaveLength(60)
      ys.forEach((y, i) => {
        expect(y).toBeCloseTo(projection.toY(bars[i].close), 6)
      })
    }
  })

  test('no overlay makes up a scale of its own', async () => {
    // Up and down, so that indicators that look for a turn find one.
    const history = makeBars(300).map((bar, i) => {
      const wave = Math.sin(i / 6) * 20
      return {
        ...bar,
        open: bar.open + wave,
        high: bar.high + wave,
        low: bar.low + wave,
        close: bar.close + wave,
      }
    })
    const viewport = { startIndex: 150, endIndex: 299 }
    const overlays = registry
      .all()
      .filter((definition) => definition.pane === 'overlay')
    expect(overlays.length).toBeGreaterThan(20)

    const drawnWithoutAsking: Array<string> = []
    for (const definition of overlays) {
      let asked = 0
      const { ctx } = recordInk()
      definition.presenter({
        ctx,
        width: 600,
        height: HEIGHT,
        viewport,
        bars: history,
        values: await definition.compute({
          bars: history,
          params: {},
          timeframeMs: 60_000,
        }),
        indicator: {
          id: 'x',
          type: definition.type,
          seriesId: 'A',
          params: {},
          pane: 'overlay',
          color: '#fff',
          visible: true,
        },
        compareMode: 'indexed',
        theme: DARK_THEME_TOKENS,
        priceToY: (price) => {
          asked += 1
          return price
        },
      })
      if (asked === 0) drawnWithoutAsking.push(definition.type)
    }
    expect(drawnWithoutAsking).toEqual([])
  })

  test('draw without a chart too, on the prices of the bars', () => {
    const presenters = [
      createDefaultIndicatorRegistry().get('SMA')!.presenter,
      createCustomIndicatorPresenter({ series: [{ key: 'value', style: 'line' }] }),
    ]
    for (const presenter of presenters) {
      const { ctx, ys } = recordInk()
      const history = makeBars(20)
      // What a host of 2.2 passes: no `priceToY`.
      const context: Omit<IndicatorPresenterContext, 'priceToY'> = {
        ctx,
        width: 600,
        height: HEIGHT,
        viewport: { startIndex: 0, endIndex: 19 },
        bars: history,
        values: history.map((bar) => ({ ts: bar.ts, value: bar.close })),
        indicator: {
          id: 'x',
          type: 'SMA',
          seriesId: 'A',
          params: {},
          pane: 'overlay',
          color: '#fff',
          visible: true,
        },
        compareMode: 'price',
        theme: DARK_THEME_TOKENS,
      }
      presenter(context as IndicatorPresenterContext)

      const range = computePriceRange(history)
      expect(ys[0]).toBeCloseTo(
        valueToY(history[0].close, range, HEIGHT),
        6,
      )
    }
  })
})

describe('drawings', () => {
  const bars = makeBars(100)
  const projection: PriceProjection = createPriceProjection(
    { range: computePriceRange(bars), mode: 'normal', basePrice: 0 },
    HEIGHT,
  )
  const context = {
    bars,
    viewport: { startIndex: 0, endIndex: 99 },
    width: 1000,
    projection,
  }

  test('an anchor before the first loaded bar keeps its distance', () => {
    expect(toXFromTs(bars[0].ts, context)).toBeCloseTo(5, 6)
    expect(toXFromTs(bars[0].ts - 50 * 60_000, context)).toBeCloseTo(-495, 6)
    expect(toXFromTs(bars[99].ts + 10 * 60_000, context)).toBeCloseTo(1095, 6)
  })

  test('a point is where it was clicked, on a percentage scale too', () => {
    const percent = createPriceProjection(
      frameFor(bars, 'percentage'),
      HEIGHT,
    )
    const point = toDrawingPoint(505, 120, { ...context, projection: percent })
    expect(point.ts).toBe(bars[50].ts)
    expect(percent.toY(point.price)).toBeCloseTo(120, 6)
  })
})

describe('zooming the price axis', () => {
  test('keeps an inverted scale inverted', () => {
    const next = zoomPriceRange({ min: 200, max: 100 }, 2, 0.5, 'normal')
    expect(next.min).toBeCloseTo(250, 9)
    expect(next.max).toBeCloseTo(50, 9)
  })

  test('zooms factors on a logarithmic scale and stays above zero', () => {
    const next = zoomPriceRange({ min: 10, max: 1000 }, 4, 0.5, 'logarithmic')
    expect(next.min).toBeCloseTo(0.01, 9)
    expect(next.max).toBeCloseTo(1_000_000, 3)
  })
})
