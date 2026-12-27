import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { RafScheduler } from '../core/engine/raf-scheduler'

type Frame = (timestamp: number) => void

let pending: Frame | null = null
const original = globalThis.requestAnimationFrame

beforeEach(() => {
  pending = null
  globalThis.requestAnimationFrame = (callback) => {
    pending = callback
    return 1
  }
})

afterEach(() => {
  globalThis.requestAnimationFrame = original
})

/** How many frames are drawn in ten seconds on a screen, all of them wanted. */
const drawn = (screenHz: number, maxFps: number, round = false): number => {
  let frames = 0
  const scheduler = new RafScheduler({
    maxFps,
    onFrame: () => {
      frames += 1
    },
  })
  for (let refresh = 1; refresh <= screenHz * 10; refresh += 1) {
    scheduler.requestFrame()
    const at = 5_000 + (refresh * 1000) / screenHz
    const callback = pending
    pending = null
    callback?.(round ? Math.round(at) : at)
  }
  return frames / 10
}

describe('RafScheduler', () => {
  test('draws every refresh when the cap is that of the screen', () => {
    expect(drawn(60, 60)).toBe(60)
    expect(drawn(60, 60, true)).toBe(60)
    expect(drawn(59.94, 60)).toBeGreaterThan(59)
    expect(drawn(120, 120)).toBe(120)
    expect(drawn(120, 120, true)).toBe(120)
  })

  test('keeps the cap on a faster screen, and gets close to it', () => {
    for (const screen of [120, 144, 165, 240]) {
      const fps = drawn(screen, 60)
      expect(fps).toBeGreaterThan(57)
      expect(fps).toBeLessThan(62)
    }
    expect(drawn(60, 30)).toBeCloseTo(30, 0)
  })

  test('does not catch up on frames nobody asked for', () => {
    let frames = 0
    const scheduler = new RafScheduler({
      maxFps: 60,
      onFrame: () => {
        frames += 1
      },
    })
    for (const at of [1_000, 9_000, 9_004, 9_008]) {
      scheduler.requestFrame()
      const callback = pending
      pending = null
      callback?.(at)
    }
    expect(frames).toBe(2)
  })
})
