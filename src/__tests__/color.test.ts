import { describe, expect, test } from 'bun:test'

import { parseColor } from '../core/render/webgl/color'

describe('parseColor', () => {
  test('reads every notation of a hex colour', () => {
    expect(parseColor('#ff0000')).toEqual([1, 0, 0, 1])
    expect(parseColor('00FF00')).toEqual([0, 1, 0, 1])
    expect(parseColor('#00f')).toEqual([0, 0, 1, 1])
    expect(parseColor('#f0f0')).toEqual([1, 0, 1, 0])
    const [r, , , a] = parseColor('#ffffff80')
    expect(r).toBe(1)
    expect(a).toBeCloseTo(0.5, 2)
  })

  test('never answers with something that is no number', () => {
    for (const color of ['', 'nonsense', '#12', '#12345', 'rgb(1, 2, 3)']) {
      expect(parseColor(color).every(Number.isFinite)).toBe(true)
    }
  })
})
