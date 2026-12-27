import { describe, expect, test } from 'bun:test'

import { computePivotPoints } from '../core/indicators/compute/pivot-points'
import { pivotPointsPresenter } from '../core/indicators/presenters/pivot-points-presenter'
import { DARK_THEME_TOKENS } from '../core/theme/tokens'
import type { ChartBar, ChartViewport, IndicatorValuePoint } from '../types'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const WIDTH = 960

/** Each day trades ten higher than the one before. */
const barsOf = (count: number, step: number): Array<ChartBar> =>
  Array.from({ length: count }, (_, index) => {
    const ts = 20_000 * DAY + index * step
    const middle = 100 + 10 * Math.floor((index * step) / DAY)
    return {
      ts,
      open: middle,
      high: middle + 2,
      low: middle - 2,
      close: middle,
      volume: 1,
    }
  })

const valuesOf = (bars: Array<ChartBar>, timeframeMs: number) =>
  computePivotPoints({
    bars,
    params: {},
    timeframeMs,
  }) as Array<IndicatorValuePoint>

/** The pivot itself of every day drawn: its price, and from where to where. */
const drawn = (
  bars: Array<ChartBar>,
  timeframeMs: number,
  viewport: ChartViewport,
) => {
  const lines: Array<{ price: number; from: number; to: number }> = []
  const labels: Array<string> = []
  let from = 0
  const ctx = {
    save: () => {},
    restore: () => {},
    setLineDash: () => {},
    beginPath: () => {},
    moveTo: (x: number) => {
      from = x
    },
    lineTo: (x: number, y: number) => {
      lines.push({ price: 1_000 - y, from, to: x })
    },
    stroke: () => {},
    fillText: (text: string) => labels.push(text),
  } as unknown as CanvasRenderingContext2D

  pivotPointsPresenter({
    ctx,
    width: WIDTH,
    height: 1_000,
    viewport,
    bars,
    values: valuesOf(bars, timeframeMs),
    indicator: {
      id: 'pivots',
      type: 'PivotPoints',
      seriesId: 'BTC-USD',
      pane: 'overlay',
      params: {},
      visible: true,
      color: '#fff',
    },
    compareMode: 'price',
    theme: DARK_THEME_TOKENS,
    priceToY: (price) => 1_000 - price,
  })
  // R3, R2, R1, then the pivot.
  return { pivots: lines.filter((_, index) => index % 7 === 3), labels }
}

describe('Pivot Points', () => {
  test('the levels of a day are the ones of the day before', () => {
    const values = valuesOf(barsOf(72, HOUR), HOUR)
    expect(values).toHaveLength(48)
    expect(values[0]).toMatchObject({ pp: 100, r1: 102, s1: 98 })
    expect(values[24]).toMatchObject({ pp: 110 })
  })

  test('each day on screen has its own, over its own bars', () => {
    const bars = barsOf(240, HOUR)
    // From noon of the fourth day to noon of the sixth, ten pixels a bar.
    const { pivots, labels } = drawn(bars, HOUR, {
      startIndex: 84,
      endIndex: 179,
    })
    expect(pivots).toEqual([
      { price: 120, from: 0, to: 120 },
      { price: 130, from: 120, to: 360 },
      { price: 140, from: 360, to: 600 },
      { price: 150, from: 600, to: 840 },
      { price: 160, from: 840, to: 960 },
    ])
    expect(labels.filter((label) => label === 'PP')).toHaveLength(5)
  })

  test('the ones of the running day go on to the edge', () => {
    const { pivots } = drawn(barsOf(60, HOUR), HOUR, {
      startIndex: 24,
      endIndex: 119,
    })
    expect(pivots).toEqual([
      { price: 100, from: 0, to: 240 },
      { price: 110, from: 240, to: 960 },
    ])
  })

  test('a day too narrow for them has no names', () => {
    const { pivots, labels } = drawn(barsOf(960, HOUR), HOUR, {
      startIndex: 0,
      endIndex: 959,
    })
    expect(pivots).toHaveLength(39)
    expect(labels).toEqual([])
  })

  test('where a bar is a day, the last one on screen speaks for all', () => {
    const { pivots } = drawn(barsOf(60, DAY), DAY, {
      startIndex: 10,
      endIndex: 41,
    })
    expect(pivots).toEqual([{ price: 500, from: 0, to: 960 }])
  })
})
