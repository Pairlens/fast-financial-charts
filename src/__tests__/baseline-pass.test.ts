import { describe, expect, test } from 'bun:test'

import { createPriceProjection } from '../core/data/price-projection'
import { renderBaselinePass } from '../core/render/canvas2d/baseline-pass'
import { makeBars } from './fixtures'
import type { BaselineConfig } from '../types'

/** Where the two halves meet, or null when nothing is drawn. */
const baseOf = (baseline?: BaselineConfig): number | null => {
  const clips: Array<Array<number>> = []
  const nothing = () => {}
  const ctx = {
    save: nothing,
    restore: nothing,
    beginPath: nothing,
    closePath: nothing,
    clip: nothing,
    moveTo: nothing,
    lineTo: nothing,
    fill: nothing,
    stroke: nothing,
    setLineDash: nothing,
    rect: (...box: Array<number>) => clips.push(box),
  } as unknown as CanvasRenderingContext2D

  renderBaselinePass({
    ctx,
    width: 800,
    bars: makeBars(50),
    viewport: { startIndex: 0, endIndex: 49 },
    projection: createPriceProjection(
      {
        range: { min: 100, max: 200 },
        mode: 'normal',
        basePrice: 100,
      },
      400,
    ),
    baseline,
    priceAxisWidth: 60,
  })
  return clips.length > 1 ? clips[1][3] : null
}

describe('the base of a baseline chart', () => {
  test('is the middle of the plot until somebody sets one', () => {
    expect(baseOf()).toBe(200)
    expect(baseOf({ topLineColor: '#fff' })).toBe(200)
    expect(baseOf({ baseValue: 175 })).toBeCloseTo(100, 6)
  })

  test('stays on the plot', () => {
    expect(baseOf({ baseValue: 5 })).toBe(400)
    expect(baseOf({ baseValue: 900 })).toBe(0)
  })
})
