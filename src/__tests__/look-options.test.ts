import { describe, expect, test } from 'bun:test'

import { createPriceProjection } from '../core/data/price-projection'
import { PaneManager } from '../core/engine/pane-manager'
import { createDefaultIndicatorRegistry } from '../core/indicators/registry'
import { renderGridPass } from '../core/render/canvas2d/grid-pass'
import { renderTextOverlayPass } from '../core/render/canvas2d/text-overlay-pass'
import { renderUiOverlayPass } from '../core/render/canvas2d/ui-overlay-pass'
import { computeMultiPaneLayout } from '../core/render/pane-layout'
import { renderVolumePass } from '../core/render/webgl/passes/volume-pass'
import { resolveTheme } from '../core/theme/resolve-theme'
import { makeBars } from './fixtures'
import type { ChartThemeInput, IndicatorInstance, PriceLine } from '../types'

const WIDTH = 800
const HEIGHT = 424
const bars = makeBars(60)
const viewport = { startIndex: 0, endIndex: 59 }

type Call = { name: string; args: Array<unknown>; ink: string; font: string }

/** A 2D context that writes down what is called on it. */
const createRecorder = () => {
  const calls: Array<Call> = []
  const state: Record<string, unknown> = {}
  const ctx = new Proxy(state, {
    get: (_, name: string) => {
      if (name in state) return state[name]
      return (...args: Array<unknown>) => {
        const ink = name.startsWith('stroke') ? 'strokeStyle' : 'fillStyle'
        calls.push({
          name,
          args,
          ink: String(state[ink]),
          font: String(state.font),
        })
        if (name === 'measureText') return { width: String(args[0]).length * 6 }
        return undefined
      }
    },
  }) as unknown as CanvasRenderingContext2D
  const named = (name: string) => calls.filter((call) => call.name === name)
  return { ctx, named }
}

const range = { min: 0, max: 200 }

const drawOverlay = (
  theme: ChartThemeInput = {},
  priceLines: Array<PriceLine> = [],
) => {
  const recorder = createRecorder()
  const resolved = resolveTheme(theme)
  renderTextOverlayPass({
    ctx: recorder.ctx,
    width: WIDTH,
    height: HEIGHT,
    bars,
    viewport,
    theme: resolved,
    projection: createPriceProjection(
      { range, mode: 'normal', basePrice: 0 },
      HEIGHT - resolved.layout.timeAxisHeight,
    ),
    lastClose: 90,
    lastBar: bars.at(-1),
    priceLines,
  })
  return { ...recorder, theme: resolved }
}

const drawCrosshair = (theme: ChartThemeInput = {}) => {
  const recorder = createRecorder()
  const resolved = resolveTheme(theme)
  const { timeAxisHeight } = resolved.layout
  const plotHeight = HEIGHT - timeAxisHeight
  renderUiOverlayPass({
    ctx: recorder.ctx,
    width: WIDTH,
    height: HEIGHT,
    theme: resolved,
    bars,
    viewport,
    projection: createPriceProjection(
      { range, mode: 'normal', basePrice: 0 },
      plotHeight,
    ),
    crosshair: { x: 300, y: 200, visible: true },
    hoveredDrawing: null,
    timeAxisHeight,
  })
  return { ...recorder, plotHeight, theme: resolved }
}

describe('labels', () => {
  test('are square, 16 px high and white on the last price unless asked', () => {
    const { named, theme } = drawOverlay()
    expect(named('roundRect')).toHaveLength(0)
    expect(named('fillRect').at(-1)!.args[3]).toBe(16)
    const price = named('fillText').find((c) => c.args[0] === '90.00')!
    expect(price.ink).toBe('#ffffff')
    expect(price.font).toBe(`${theme.fontSizeAxis}px ${theme.fontFamilyMono}`)
  })

  test('take their height, corners and ink from the theme', () => {
    const { named } = drawOverlay(
      { axisLabelText: '#123456', layout: { labelHeight: 20, labelRadius: 5 } },
      [{ price: 50, color: '#abcdef' }],
    )
    const boxes = named('roundRect')
    expect(boxes).toHaveLength(2)
    for (const box of boxes) {
      expect(box.args[3]).toBe(20)
      expect(box.args[4]).toBe(5)
    }
    for (const text of ['90.00', '50.00']) {
      const label = named('fillText').filter((c) => c.args[0] === text)
      expect(label.at(-1)!.ink).toBe('#123456')
    }
  })

  test('the crosshair has the same ones, its time in the middle of the axis', () => {
    const { named, plotHeight, theme } = drawCrosshair({
      fontFamilyLabel: 'Reading',
      fontSizeLabel: 12,
      layout: { labelHeight: 20, labelRadius: 5 },
    })
    expect(named('roundRect').map((box) => box.args[4])).toEqual([5, 5])
    const [price, time] = named('fillText')
    expect(price.font).toContain(theme.fontFamilyMono)
    expect(time.font).toBe('12px Reading')
    expect(time.args[2]).toBe(plotHeight + theme.layout.timeAxisHeight / 2)
  })

  test('words and dates have a face of their own, prices keep theirs', () => {
    const { named, theme } = drawOverlay(
      { fontFamilyLabel: 'Reading', fontSizeLabel: 12 },
      [{ price: 50, color: '#abcdef', title: 'Entry' }],
    )
    const fontOf = (text: string) =>
      named('fillText').find((c) => c.args[0] === text)!.font
    expect(fontOf('Entry')).toBe('12px Reading')
    expect(fontOf('50.00')).toContain(theme.fontFamilyMono)
  })

  test('a title can be a tag next to the axis', () => {
    const { named, theme } = drawOverlay({}, [
      { price: 50, color: '#abcdef', title: 'Entry', titleChip: true },
    ])
    const [x, , width] = named('roundRect')[0].args as Array<number>
    expect(x + width).toBe(WIDTH - theme.layout.priceAxisWidth - 3)
    const title = named('fillText').find((c) => c.args[0] === 'Entry')!
    expect(title.ink).toBe(theme.axisBackground)
  })

  test('no price is cut in half at the top or the bottom', () => {
    const { named, theme } = drawOverlay()
    const prices = named('fillText').map((c) => c.args[0])
    expect(prices).not.toContain('200.00')
    expect(prices).not.toContain('0.00')
    const step = 200 / theme.layout.gridRows
    expect(prices).toContain((200 - step).toFixed(2))
  })
})

describe('grid', () => {
  const lines = (layout: ChartThemeInput['layout']) => {
    const { ctx, named } = createRecorder()
    const resolved = resolveTheme({ layout: { timeAxisHeight: 24, ...layout } })
    renderGridPass({
      ctx,
      width: WIDTH,
      height: HEIGHT,
      theme: resolved,
      timeTicks: [
        { x: 100, label: '10:00', labelX: 100 },
      ] as unknown as Parameters<typeof renderGridPass>[0]['timeTicks'],
    })
    return named('moveTo').map((call) => call.args)
  }

  test('has rows between the edges and a column at each date', () => {
    const drawn = lines({ gridRows: 4 })
    expect(drawn.map(([, y]) => y)).toEqual([100, 200, 300, 0])
  })

  test('without columns has no vertical line and none above the dates', () => {
    expect(
      lines({ gridRows: 4, gridColumns: 0 }).map(([, y]) => y),
    ).toEqual([100, 200, 300])

    const plotHeight = HEIGHT - 24
    const border = (theme: ChartThemeInput) =>
      drawOverlay(theme)
        .named('moveTo')
        .filter(({ args }) => args[0] === 0 && args[1] === plotHeight)
    expect(border({ layout: { timeAxisHeight: 24 } })).toHaveLength(1)
    expect(
      border({ layout: { timeAxisHeight: 24, gridColumns: 0 } }),
    ).toHaveLength(0)
  })
})

describe('volume under the candles', () => {
  test('is as faint as always, whatever the opacity of its colour', () => {
    const colors: Array<ReadonlyArray<number>> = []
    renderVolumePass({
      bars: bars.map((bar, index) =>
        index % 2 ? bar : { ...bar, close: bar.open - 1 },
      ),
      viewport,
      theme: resolveTheme({
        indicator: { volume: { up: '#ff000026', down: '#ff0000' } },
      }),
      lineProgram: {
        draw: (_: Float32Array, color: ReadonlyArray<number>) =>
          colors.push(color),
      } as unknown as Parameters<typeof renderVolumePass>[0]['lineProgram'],
    })
    expect(colors).toEqual([
      [1, 0, 0, 0.45],
      [1, 0, 0, 0.45],
    ])
  })
})

describe('indicators', () => {
  const draw = (type: 'SuperTrend' | 'RSI', theme: ChartThemeInput) => {
    const { ctx, named } = createRecorder()
    const definition = createDefaultIndicatorRegistry().get(type)!
    const indicator: IndicatorInstance = {
      id: 'one',
      seriesId: 'main',
      type,
      pane: 'overlay',
      visible: true,
      color: '#c0ffee',
      params: {},
    }
    definition.presenter({
      ctx,
      width: WIDTH,
      height: HEIGHT,
      bars,
      viewport,
      indicator,
      theme: resolveTheme(theme),
      values: bars.map((bar, index) => ({
        ts: bar.ts,
        value: index,
        direction: index < 30 ? 1 : -1,
      })),
      priceToY: (price: number) => price,
    } as unknown as Parameters<typeof definition.presenter>[0])
    return named
  }

  test('SuperTrend in one colour is broken where it changes sides', () => {
    const named = draw('SuperTrend', {
      indicator: { supertrend: { up: 'line' } },
    })
    const strokes = named('stroke')
    expect(strokes).toHaveLength(2)
    expect(strokes.every((stroke) => stroke.ink === '#c0ffee')).toBe(true)
    expect(named('lineTo')).toHaveLength(58)
  })

  test('their names can be left to the host', () => {
    expect(draw('RSI', {})('fillText').length).toBeGreaterThan(
      draw('RSI', { layout: { indicatorTitles: false } })('fillText').length,
    )
  })
})

describe('room for indicator panes', () => {
  const separate = (count: number): Array<IndicatorInstance> =>
    Array.from({ length: count }, (_, index) => ({
      id: String(index),
      seriesId: 'main',
      type: 'RSI',
      pane: 'separate',
      visible: true,
      color: '#ffffff',
      params: {},
    }))
  const heights = (panes: PaneManager) =>
    [1, 2, 3, 6].map(
      (count) =>
        computeMultiPaneLayout(1_000, separate(count), panes).indicatorHeight,
    )

  test('is the same for all of them, or grows with their number', () => {
    const panes = new PaneManager()
    expect(heights(panes)).toEqual([280, 280, 280, 280])
    panes.grows = true
    expect(heights(panes)).toEqual([240, 400, 560, 560])
  })

  test('is what somebody dragged it to', () => {
    const panes = new PaneManager()
    panes.grows = true
    panes.setUserPanesRatio(0.3)
    expect(heights(panes)).toEqual([300, 300, 300, 300])
  })
})
