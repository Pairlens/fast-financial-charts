import { describe, expect, test } from 'bun:test'

import {
  hasKeyboard,
  joinKeyboard,
  leaveKeyboard,
  takeKeyboard,
} from '../core/engine/keyboard-owner'

describe('the chart that listens to the keyboard', () => {
  test('is the one the pointer was on last', () => {
    const [first, second, third] = [{}, {}, {}]
    const owner = () =>
      [first, second, third].filter((chart) => hasKeyboard(chart))

    joinKeyboard(first)
    expect(owner()).toEqual([first])
    joinKeyboard(second)
    joinKeyboard(third)
    expect(owner()[0]).toBe(first)

    takeKeyboard(second)
    expect(owner()).toHaveLength(1)
    expect(owner()[0]).toBe(second)

    // Closed: the one before it has the keys again.
    leaveKeyboard(second)
    expect(owner()[0]).toBe(first)
    leaveKeyboard(first)
    expect(owner()[0]).toBe(third)
    leaveKeyboard(third)
    expect(owner()).toHaveLength(0)
  })
})
