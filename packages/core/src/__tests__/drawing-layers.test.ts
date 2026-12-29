import { describe, expect, test } from 'bun:test'

import { createDrawing } from '../core/drawings/create'
import {
  arrangeDrawings,
  layersOf,
  stepDrawing,
} from '../core/drawings/layers'
import type { DrawingObject } from '../types'

const make = (id: string, behindSeries?: boolean): DrawingObject =>
  createDrawing('hline', [{ ts: 0, price: 1 }], {
    id,
    ...(behindSeries && { behindSeries }),
  })

const ALL = [make('a'), make('b', true), make('c'), make('d')]

describe('the order of the drawings', () => {
  test('is read from the back to the front', () => {
    expect(layersOf(ALL)).toEqual({ behind: ['b'], inFront: ['a', 'c', 'd'] })
  })

  test('changes only what has to', () => {
    const after = arrangeDrawings(ALL, {
      behind: ['b', 'c'],
      inFront: ['a', 'd'],
    })
    expect(layersOf(after)).toEqual({ behind: ['b', 'c'], inFront: ['a', 'd'] })
    expect(after).toContain(ALL[0])
    expect(after).toContain(ALL[1])
    expect('behindSeries' in arrangeDrawings(after, layersOf(ALL))[2]).toBe(
      false,
    )
  })

  test('the same order is the same list', () => {
    const sorted = arrangeDrawings(ALL, layersOf(ALL))
    expect(arrangeDrawings(sorted, layersOf(sorted))).toBe(sorted)
    expect(stepDrawing(sorted, 'd', 'front')).toBe(sorted)
    expect(stepDrawing(sorted, 'b', 'back')).toBe(sorted)
    expect(stepDrawing(sorted, 'nobody', 'front')).toBe(sorted)
  })

  test('nobody is lost who is not mentioned, and nobody made up', () => {
    const after = arrangeDrawings(ALL, { behind: [], inFront: ['d', 'x'] })
    expect(layersOf(after)).toEqual({ behind: ['b'], inFront: ['d', 'a', 'c'] })
  })

  test('the candles are one step', () => {
    const behind = stepDrawing(ALL, 'a', 'backward')
    expect(layersOf(behind)).toEqual({
      behind: ['b', 'a'],
      inFront: ['c', 'd'],
    })
    expect(layersOf(stepDrawing(behind, 'a', 'forward'))).toEqual(layersOf(ALL))
    expect(layersOf(stepDrawing(ALL, 'd', 'back')).behind).toEqual(['d', 'b'])
    expect(layersOf(stepDrawing(ALL, 'b', 'front')).inFront.at(-1)).toBe('b')
  })
})
