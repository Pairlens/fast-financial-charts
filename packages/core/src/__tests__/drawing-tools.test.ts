import { describe, expect, test } from 'bun:test'

import { BUILT_IN_TOOLS } from '../core/drawings/built-in'
import { pointsOf } from '../core/drawings/shape'
import { createChart, useFakePage } from './fake-input'
import type { BuiltInTool } from '../core/drawings/built-in'
import type { DrawingObject, DrawingPoint } from '../types'

useFakePage()

const SHIFT = { shiftKey: true }
const ALT = { altKey: true }

/** One for each click of the longest tool, none near another. */
const PLACES: Array<[number, number]> = [
  [100, 420],
  [200, 250],
  [300, 380],
  [400, 200],
  [500, 330],
  [600, 210],
  [700, 300],
]

const ALL = Object.entries(BUILT_IN_TOOLS).map(
  ([type, { points }]) => [type as BuiltInTool, points] as const,
)

const ONCE = { interaction: { drawingToolMode: 'single-use' } } as const
const PINNED = { interaction: { drawingToolMode: 'sticky' } } as const
const MAGNET = {
  interaction: { drawingToolMode: 'single-use', drawingSnap: true },
} as const

const pricesOf = (drawing: DrawingObject): Array<number> =>
  pointsOf(drawing).map(({ price }) => price)

describe('every tool is made the same way', () => {
  test.each(ALL)('%s: a click for each point', (type, points) => {
    const chart = createChart({ ...ONCE, activeTool: type })
    if (points === -1) {
      chart.drag(PLACES[0], PLACES[1])
      chart.press('Escape')
      return
    }
    const clicks = points === 0 ? 4 : points
    PLACES.slice(0, clicks).forEach((place, index) => {
      // Until then it is nobody's business but that of the hand.
      expect(chart.drawings()).toEqual([])
      if (index < clicks) chart.click(...place)
    })
    if (points === 0) chart.press('Enter')

    const [drawing] = chart.drawings()
    expect(drawing.type).toBe(type)
    expect(pointsOf(drawing)).toHaveLength(clicks)
    expect(chart.changes).toEqual(['add'])
    // It is there to be changed, and the pointer is a pointer again.
    expect(chart.selectedId()).toBe(drawing.id)
    expect(chart.tool()).toBe(null)
    chart.history.undo()
    expect(chart.drawings()).toEqual([])
  })

  test.each(ALL.filter(([type, n]) => n === 2 && type !== 'short-position'))(
    '%s: or pulled open',
    (type) => {
      const chart = createChart({ ...ONCE, activeTool: type })
      chart.drag([200, 300], [400, 200])
      const [drawing] = chart.drawings()
      const [start, end] = pointsOf(drawing)
      expect(end.ts).toBeGreaterThan(start.ts)
      expect(end.price).toBeGreaterThan(start.price)
      expect(chart.changes).toEqual(['add'])
    },
  )

  test.each(ALL.filter(([, points]) => points === -1))(
    '%s: along the way of the pointer',
    (type) => {
      const chart = createChart({ ...ONCE, activeTool: type })
      chart.send('pointerdown', 200, 300)
      for (let step = 1; step <= 20; step += 1) {
        chart.move(200 + step * 5, 300 + Math.sin(step) * 20)
      }
      expect(chart.drawings()).toEqual([])
      chart.send('pointerup', 300, 300)
      expect(pointsOf(chart.drawings()[0]).length).toBeGreaterThan(15)
    },
  )

  test('a slip of the pen is no drawing', () => {
    const chart = createChart({ ...ONCE, activeTool: 'brush' })
    chart.click(200, 300)
    expect(chart.drawings()).toEqual([])
    expect(chart.editor.maker.hasDraft).toBe(false)
    expect(chart.tool()).toBe('brush')
  })
})

describe('while one is made', () => {
  test('two clicks on one spot are not a line', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(200, 300)
    chart.click(203, 301)
    expect(chart.drawings()).toEqual([])
    chart.click(400, 200)
    expect(chart.drawings()).toHaveLength(1)
  })

  test('the host hears which point comes next', () => {
    const chart = createChart({ ...ONCE, activeTool: 'xabcd-pattern' })
    chart.move(100, 100)
    expect(chart.heard('drawingPlacing')).toMatchObject({
      tool: 'xabcd-pattern',
      placed: 0,
      needed: 5,
      x: 100,
      y: 100,
    })
    chart.click(...PLACES[0])
    chart.click(...PLACES[1])
    expect(chart.heard('drawingPlacing')).toMatchObject({ placed: 2 })
    chart.press('Escape')
    chart.press('Escape')
    expect(chart.heard('drawingPlacing')).toBe(null)
  })

  test('Shift goes straight on: level, upright or in between', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(200, 300)
    chart.click(400, 312, SHIFT)
    const [level] = chart.drawings()
    expect(pricesOf(level)[1]).toBe(pricesOf(level)[0])

    chart.store.setActiveTool('line')
    chart.click(200, 300)
    chart.click(208, 100, SHIFT)
    const [start, end] = pointsOf(chart.drawings()[1])
    expect(end.ts).toBe(start.ts)

    chart.store.setActiveTool('line')
    chart.click(200, 300)
    const from = { ...chart.input.pointer.crosshair }
    chart.move(300, 220, SHIFT)
    const { x, y } = chart.input.pointer.crosshair
    expect(from.y - y).toBeCloseTo(x - from.x)
  })

  test('Shift works without moving the pointer', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(200, 300)
    chart.move(400, 312)
    expect(chart.input.pointer.crosshair.y).toBe(312)
    chart.press('Shift', SHIFT)
    expect(chart.input.pointer.crosshair.y).toBeCloseTo(300)
    expect(chart.heard('drawingPlacing')?.isStraight).toBe(true)
  })

  test('the magnet holds on to a price of the bar, Alt lets go of it', () => {
    const chart = createChart({ ...MAGNET, activeTool: 'hline' })
    const bar = chart.plot.bars[chart.plot.slotAt(300)]
    const y = (chart.plot.priceToY(bar.high) as number) - 9
    chart.move(300, y)
    expect(chart.heard('drawingPlacing')).toMatchObject({
      caught: 'high',
      price: bar.high,
    })
    chart.press('Alt', ALT)
    expect(chart.heard('drawingPlacing')?.caught).toBe(null)

    chart.click(300, y)
    expect(chart.drawings()[0]).toMatchObject({ price: bar.high })
    // Further away than that nobody meant the bar.
    chart.store.setActiveTool('hline')
    chart.click(300, y - 40)
    const [, free] = pricesOf(chart.drawings()[1])
    expect(free).not.toBe(bar.high)
  })

  test('Backspace takes a point back, and the drawing with the last', () => {
    const chart = createChart({ ...ONCE, activeTool: 'polyline' })
    for (const place of PLACES.slice(0, 3)) chart.click(...place)
    expect(chart.press('Backspace').defaultPrevented).toBe(true)
    expect(chart.editor.maker.inHand?.placed).toHaveLength(2)
    chart.press('Backspace')
    chart.press('Backspace')
    expect(chart.editor.maker.hasDraft).toBe(false)
    expect(chart.tool()).toBe('polyline')
  })

  test('Enter does not end one that is not complete', () => {
    const chart = createChart({ ...ONCE, activeTool: 'channel' })
    chart.click(...PLACES[0])
    chart.click(...PLACES[1])
    chart.press('Enter')
    expect(chart.drawings()).toEqual([])
    expect(chart.editor.maker.hasDraft).toBe(true)
  })

  test('a click on the first point closes a polyline', () => {
    const chart = createChart({ ...ONCE, activeTool: 'polyline' })
    for (const place of PLACES.slice(0, 3)) chart.click(...place)
    chart.click(PLACES[0][0] + 3, PLACES[0][1] - 2)
    const points = pointsOf(chart.drawings()[0])
    expect(points).toHaveLength(4)
    expect(points[3]).toEqual(points[0])
  })

  test('Escape: the points, then the tool, then the selection', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(...PLACES[0])
    chart.click(...PLACES[1])
    chart.store.setActiveTool('channel')
    chart.click(...PLACES[2])
    expect(chart.press('Escape').defaultPrevented).toBe(true)
    expect(chart.editor.maker.hasDraft).toBe(false)
    expect(chart.tool()).toBe('channel')
    chart.press('Escape')
    expect(chart.tool()).toBe(null)
    expect(chart.selectedId()).not.toBe(null)
    chart.press('Escape')
    expect(chart.selectedId()).toBe(null)
    // With nothing left to leave it is somebody else's key.
    expect(chart.press('Escape').defaultPrevented).toBe(false)
    expect(chart.drawings()).toHaveLength(1)
  })

  test('another tool does not go on with it', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(...PLACES[0])
    chart.store.setActiveTool('rectangle')
    chart.click(...PLACES[1])
    expect(chart.drawings()).toEqual([])
    chart.click(...PLACES[2])
    expect(chart.drawings()).toMatchObject([{ type: 'rectangle' }])
  })

  test('a second finger places nothing', () => {
    const chart = createChart({ ...ONCE, activeTool: 'line' })
    chart.click(...PLACES[0])
    chart.send('pointerdown', 300, 300, { isPrimary: true })
    chart.input.pointer.yieldToPinch()
    chart.send('pointermove', 340, 300, { isPrimary: true })
    chart.send('pointerup', 340, 300, { isPrimary: true })
    chart.input.pointer.isPinching = false
    expect(chart.drawings()).toEqual([])
    expect(chart.editor.maker.inHand?.placed).toHaveLength(1)
  })
})

describe('the pin', () => {
  test('keeps the tool for the next one, and selects nothing', () => {
    const chart = createChart({ ...PINNED, activeTool: 'line' })
    for (const place of PLACES.slice(0, 4)) chart.click(...place)
    expect(chart.drawings()).toHaveLength(2)
    expect(chart.tool()).toBe('line')
    expect(chart.selectedId()).toBe(null)
  })

  test('words are asked for all the same', async () => {
    const chart = createChart({ ...PINNED, activeTool: 'text' })
    chart.click(300, 300)
    await Promise.resolve()
    const [drawing] = chart.drawings()
    expect(chart.selectedId()).toBe(drawing.id)
    expect(chart.heard('drawingWordsRequest')).toEqual({
      drawingId: drawing.id,
      text: 'Text',
      isNew: true,
    })
    expect(chart.tool()).toBe('text')
  })
})

describe('a measurement', () => {
  test('goes when nobody looks at it any more', () => {
    const chart = createChart({ ...ONCE, activeTool: 'measure' })
    chart.click(200, 300)
    chart.click(400, 200)
    expect(chart.drawings()).toHaveLength(1)
    chart.click(700, 80)
    expect(chart.drawings()).toEqual([])
  })

  test('there is only one', () => {
    const chart = createChart({ ...PINNED, activeTool: 'measure' })
    for (const place of PLACES.slice(0, 4)) chart.click(...place)
    expect(chart.drawings()).toHaveLength(1)
    chart.store.setActiveTool('line')
    expect(chart.drawings()).toEqual([])
  })
})

describe('a new drawing', () => {
  test('looks like the last one of its tool', () => {
    const chart = createChart({ ...ONCE, activeTool: 'rectangle' })
    chart.store.updateDrawingStyleDefaults({
      rectangle: { color: '#abcdef', lineWidth: 3, fillOpacity: 0.3 },
    })
    chart.drag([200, 300], [400, 200])
    expect(chart.drawings()[0]).toMatchObject({
      color: '#abcdef',
      lineWidth: 3,
      fillOpacity: 0.3,
    })
  })

  test('long and short come with a stop', () => {
    const chart = createChart({ ...ONCE, activeTool: 'long-position' })
    chart.drag([200, 300], [400, 200])
    const [drawing] = chart.drawings()
    const [entry, target] = pricesOf(drawing)
    expect((drawing as { stop: number }).stop).toBeLessThan(entry)
    expect(target).toBeGreaterThan(entry)
  })

  test('who pulls a short up means its stop, and it stays a short', () => {
    const chart = createChart({ ...ONCE, activeTool: 'short-position' })
    chart.drag([200, 300], [400, 200])
    const [drawing] = chart.drawings()
    const [entry, target] = pricesOf(drawing)
    expect((drawing as { stop: number }).stop).toBeGreaterThan(entry)
    expect(target).toBeLessThan(entry)
  })
})

describe('a shape of the host', () => {
  const box = (points: Array<DrawingPoint>, id: string): DrawingObject => ({
    id,
    type: 'custom:box',
    color: '#fff',
    lineWidth: 1,
    visible: true,
    points,
  })
  const definition = {
    type: 'custom:box',
    createDefault: ({ id, point }: { id: string; point: DrawingPoint }) =>
      box([point], id),
    hitTest: () => null,
    render: () => undefined,
    getHandles: () => [],
  } as const

  test('without a number of points it is pulled open', () => {
    const chart = createChart({ ...ONCE })
    chart.editor.scene.registry.register({
      ...definition,
      onDrag: (drawing, point) =>
        box([pointsOf(drawing)[0], point], drawing.id),
    })
    chart.store.setActiveTool('custom:box')
    chart.drag([200, 300], [400, 200])
    const [drawing] = chart.drawings() as Array<{ points: Array<DrawingPoint> }>
    expect(drawing.points).toHaveLength(2)
    expect(drawing.points[1].price).toBeGreaterThan(drawing.points[0].price)
  })

  test('with one it takes the clicks', () => {
    const chart = createChart({ ...ONCE })
    chart.editor.scene.registry.register({
      ...definition,
      pointCount: 3,
      onPointAdded: (drawing, point) =>
        box(
          [...(drawing as { points: Array<DrawingPoint> }).points, point],
          drawing.id,
        ),
    })
    chart.store.setActiveTool('custom:box')
    for (const place of PLACES.slice(0, 3)) chart.click(...place)
    const [drawing] = chart.drawings() as Array<{ points: Array<DrawingPoint> }>
    expect(drawing.points).toHaveLength(3)
  })
})
