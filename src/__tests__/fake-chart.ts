import {
  createPricePassState,
  renderPricePass,
} from '../core/render/webgl/passes/price-pass'
import { AreaProgram } from '../core/render/webgl/programs/area-program'
import { BarProgram } from '../core/render/webgl/programs/bar-program'
import { CandleProgram } from '../core/render/webgl/programs/candle-program'
import { LineProgram } from '../core/render/webgl/programs/line-program'
import { ThickLineProgram } from '../core/render/webgl/programs/thick-line-program'
import { THEME_TOKENS } from '../core/theme/tokens'
import { FakeGl } from './fake-gl'
import type { FakeDraw } from './fake-gl'
import type { ChartBar, ChartSeriesInput, ChartType } from '../types'

type Input = Parameters<typeof renderPricePass>[0]

export type Frame = {
  /** What was drawn in this frame, by program. */
  candle: Array<FakeDraw>
  bar: Array<FakeDraw>
  line: Array<FakeDraw>
  area: Array<FakeDraw>
  thickLine: Array<FakeDraw>
  /** Floats sent to the graphics card for it. */
  uploaded: number
  result: ReturnType<typeof renderPricePass>
}

/** The price pass of one chart, on a graphics card that can be looked at. */
export const createFakeChart = () => {
  const cards = {
    candle: new FakeGl(),
    bar: new FakeGl(),
    line: new FakeGl(),
    area: new FakeGl(),
    thickLine: new FakeGl(),
  }
  const programs = {
    candleProgram: new CandleProgram(cards.candle.gl),
    barProgram: new BarProgram(cards.bar.gl),
    lineProgram: new LineProgram(cards.line.gl),
    areaProgram: new AreaProgram(cards.area.gl),
    thickLineProgram: new ThickLineProgram(cards.thickLine.gl),
  }
  const state = createPricePassState()

  return {
    state,
    render: (
      data: Array<ChartBar> | Array<ChartSeriesInput>,
      chartType: ChartType,
      changed: Input['changed'] = 'bars',
      more: Partial<Input> = {},
    ): Frame => {
      const series =
        data.length > 0 && 'bars' in data[0]
          ? (data as Array<ChartSeriesInput>)
          : [{ id: 'BTC-USD', bars: data as Array<ChartBar> }]
      for (const card of Object.values(cards)) {
        card.draws.length = 0
        card.uploads.length = 0
      }
      const result = renderPricePass({
        series,
        viewport: {
          startIndex: 0,
          endIndex: Math.max(0, series[0].bars.length - 1),
        },
        compareMode: 'indexed',
        chartType,
        priceScaleMode: 'normal',
        theme: THEME_TOKENS,
        ...programs,
        changed,
        canvasPixelWidth: 1920,
        canvasPixelHeight: 1080,
        dpr: 1,
        state,
        ...more,
      })
      return {
        candle: [...cards.candle.draws],
        bar: [...cards.bar.draws],
        line: [...cards.line.draws],
        area: [...cards.area.draws],
        thickLine: [...cards.thickLine.draws],
        uploaded: Object.values(cards)
          .flatMap((card) => card.uploads)
          .reduce((sum, floats) => sum + floats, 0),
        result,
      }
    },
  }
}

/** Every chart type the price pass draws itself. */
export const DRAWN_TYPES: ReadonlyArray<ChartType> = [
  'candles',
  'hollowCandles',
  'heikinAshi',
  'bar',
  'line',
  'area',
  'stepLine',
  'hlcArea',
  'histogram',
  'highLow',
  'column',
  'renko',
  'lineBreak',
  'kagi',
  'pointFigure',
]

/** In what an item is made of, where the values are and where the bar indexes. */
const LAYOUT = {
  candle: { values: [0, 1, 2, 3], indexes: [4] },
  bar: { values: [0, 1, 2, 3], indexes: [4] },
  thickLine: { values: [1, 3, 5], indexes: [0, 2, 4] },
  area: { values: [1], indexes: [0] },
} as const

/**
 * The same items with pixels in them: x from the left and y from the top of a
 * plot of 1920 by 1080, the way the vertex shaders work them out.
 */
export const inPixels = (
  frame: Frame,
  program: keyof typeof LAYOUT,
): Array<Array<Array<number>>> =>
  frame[program].map(({ items, uniforms }) => {
    const u = uniforms as Record<string, number>
    const { values, indexes } = LAYOUT[program]
    return items.map((item) =>
      item.map((field, at) => {
        if ((values as ReadonlyArray<number>).includes(at)) {
          return (1 - (field * u.u_yScale + u.u_yOffset)) * 540
        }
        if ((indexes as ReadonlyArray<number>).includes(at)) {
          return (field * u.u_xScale + u.u_xOffset + 1) * 960
        }
        return field
      }),
    )
  })

/** How far two frames are apart at most, in pixels. Infinity: other items. */
export const difference = (a: Frame, b: Frame): number => {
  let most = 0
  for (const program of ['candle', 'bar', 'thickLine', 'area'] as const) {
    const left = inPixels(a, program)
    const right = inPixels(b, program)
    if (left.length !== right.length) return Number.POSITIVE_INFINITY
    left.forEach((items, draw) => {
      if (items.length !== right[draw].length) {
        most = Number.POSITIVE_INFINITY
        return
      }
      items.forEach((item, index) =>
        item.forEach((field, at) => {
          most = Math.max(most, Math.abs(field - right[draw][index][at]))
        }),
      )
    })
  }
  return most
}
