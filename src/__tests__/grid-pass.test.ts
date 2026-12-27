import { describe, expect, test } from 'bun:test'

import { renderGridPass } from '../core/render/canvas2d/grid-pass'
import { DARK_THEME_TOKENS } from '../core/theme/tokens'

describe('the layer below the candles', () => {
  test('is a background, what lies behind the lines, then the lines', () => {
    const calls: Array<string> = []
    const ctx = {
      clearRect: () => calls.push('clear'),
      fillRect: () => calls.push('background'),
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => calls.push('line'),
    } as unknown as CanvasRenderingContext2D

    renderGridPass({
      ctx,
      width: 800,
      height: 400,
      theme: DARK_THEME_TOKENS,
      behindLines: () => calls.push('behind'),
    })

    expect(calls.slice(0, 4)).toEqual(['clear', 'background', 'behind', 'line'])
  })
})
