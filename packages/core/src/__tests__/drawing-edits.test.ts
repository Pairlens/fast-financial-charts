import { describe, expect, test } from 'bun:test'

import { createDrawing } from '../core/drawings/create'
import { pointsOf } from '../core/drawings/shape'
import { createChart, useFakePage } from './fake-input'
import type { DrawingObject, DrawingPoint } from '../types'

useFakePage()

const SHIFT = { shiftKey: true }

type Chart = ReturnType<typeof createChart>

/** The point at a place of the plot, on the bar there. */
const at = (chart: Chart, x: number, y: number): DrawingPoint => ({
  ts: chart.plot.xToTime(x) as number,
  price: chart.plot.projection.toPrice(y),
})

/** A chart with one drawing, selected. */
const withOne = (
  make: (chart: Chart) => DrawingObject,
  options: Parameters<typeof createChart>[0] = {},
): Chart => {
  const chart = createChart(options)
  const drawing = make(chart)
  chart.store.setDrawings([drawing])
  chart.store.setSelectedDrawingId(drawing.id)
  chart.changes.length = 0
  return chart
}

const line = (chart: Chart): DrawingObject =>
  createDrawing('line', [at(chart, 200, 300), at(chart, 400, 200)])

const placesOf = (chart: Chart): Array<{ x: number; y: number }> =>
  pointsOf(chart.drawings()[0]).map(({ ts, price }) => ({
    x: chart.editor.scene.toX(ts),
    y: chart.editor.scene.toY(price),
  }))

const middleOf = (chart: Chart): [number, number] => {
  const [a, b] = placesOf(chart)
  return [(a.x + b.x) / 2, (a.y + b.y) / 2]
}

describe('moving a drawing', () => {
  test('is one step to undo, and none for a click', () => {
    const chart = withOne(line)
    const [before] = chart.drawings()
    const [x, y] = middleOf(chart)
    chart.click(x, y)
    expect(chart.drawings()[0]).toBe(before)

    chart.drag([x, y], [x + 60, y + 40])
    const places = placesOf(chart)
    expect(places[0].y).toBeCloseTo(340)
    expect(places[1].y).toBeCloseTo(240)
    chart.history.undo()
    expect(pointsOf(chart.drawings()[0])).toEqual(pointsOf(before))
    chart.history.redo()
    expect(placesOf(chart)[0].y).toBeCloseTo(340)
  })

  test('Shift keeps it on one axis', () => {
    const chart = withOne(line)
    const [x, y] = middleOf(chart)
    const [before] = placesOf(chart)
    chart.drag([x, y], [x + 80, y + 12], SHIFT)
    const [after] = placesOf(chart)
    expect(after.y).toBeCloseTo(before.y)
    expect(after.x).toBeGreaterThan(before.x + 60)
  })

  test('Escape puts it back where it was', () => {
    const chart = withOne(line)
    const [before] = chart.drawings()
    const [x, y] = middleOf(chart)
    chart.send('pointerdown', x, y)
    chart.move(x + 60, y + 40)
    expect(chart.drawings()[0]).not.toEqual(before)
    chart.press('Escape')
    chart.move(x + 90, y + 40)
    chart.send('pointerup', x + 90, y + 40)
    expect(chart.drawings()[0]).toEqual(before)
    expect(chart.selectedId()).toBe(before.id)
  })

  test('on a logarithmic axis it keeps the shape one sees', () => {
    const chart = createChart()
    chart.plot.setFrames({
      range: { min: 10, max: 1000 },
      mode: 'logarithmic',
      basePrice: 0,
    })
    chart.store.setDrawings([line(chart)])
    const [x, y] = middleOf(chart)
    const before = placesOf(chart)
    chart.drag([x, y], [x, y + 90])
    const after = placesOf(chart)
    expect(after[0].y - before[0].y).toBeCloseTo(90)
    expect(after[1].y - before[1].y).toBeCloseTo(90)
  })

  test('a level goes to the prices of the bars with the magnet', () => {
    const chart = withOne(
      (it) => createDrawing('hline', [at(it, 300, 500)]),
      { interaction: { drawingSnap: true } },
    )
    const bar = chart.plot.bars[chart.plot.slotAt(300)]
    const y = chart.plot.priceToY(bar.low) as number
    // Not by its handle, which is in the middle.
    chart.drag([300, 500], [300, y + 6])
    expect(chart.drawings()[0]).toMatchObject({ price: bar.low })
  })

  test('a locked one is selected and stays where it is', () => {
    const chart = withOne((it) => ({ ...line(it), locked: true }))
    const [before] = chart.drawings()
    chart.editor.select(null)
    const [x, y] = middleOf(chart)
    const { startIndex } = chart.view()
    chart.drag([x, y], [x + 60, y + 40])
    expect(chart.drawings()[0]).toBe(before)
    expect(chart.selectedId()).toBe(before.id)
    // And the chart does not go along instead.
    expect(chart.view().startIndex).toBe(startIndex)
  })
})

describe('the handles', () => {
  test('one end of a line, with the other as it is', () => {
    const chart = withOne(line)
    const [start, end] = placesOf(chart)
    chart.drag([end.x, end.y], [500, 120])
    const after = placesOf(chart)
    expect(after[0]).toEqual(start)
    expect(after[1].y).toBeCloseTo(120)
  })

  test('the side of a box moves that side only', () => {
    const chart = withOne((it) =>
      createDrawing('rectangle', [at(it, 200, 300), at(it, 400, 200)]),
    )
    const [a, b] = placesOf(chart)
    chart.drag([b.x, 250], [500, 100])
    const after = placesOf(chart)
    expect(after[0]).toEqual(a)
    expect(after[1].y).toBeCloseTo(b.y)
    expect(after[1].x).toBeGreaterThan(b.x + 60)
  })

  test('the target of a long cannot go below its entry', () => {
    const chart = withOne((it) =>
      createDrawing('long-position', [at(it, 200, 300), at(it, 400, 200)]),
    )
    const [entry, target] = placesOf(chart)
    chart.drag([(entry.x + target.x) / 2, target.y], [300, 500])
    const [bought, sold] = pointsOf(chart.drawings()[0])
    expect(sold.price).toBe(bought.price)
  })

  test('hidden and locked drawings have none', () => {
    const chart = withOne((it) => ({ ...line(it), locked: true }))
    const [start] = placesOf(chart)
    expect(chart.editor.pick(start.x, start.y)?.handle).toBeUndefined()
    chart.store.patchDrawing(chart.drawings()[0].id, { visible: false })
    expect(chart.editor.pick(start.x, start.y)).toBe(null)
  })
})

describe('what the pointer is on', () => {
  test('is the drawing in front, or the nearest', () => {
    const chart = createChart()
    const level = (id: string, y: number, more = {}): DrawingObject =>
      createDrawing('hline', [at(chart, 300, y)], { id, ...more })
    chart.store.setDrawings([
      level('front', 300),
      level('behind', 300, { behindSeries: true }),
      level('near', 312),
    ])
    expect(chart.editor.pick(100, 300)?.drawing.id).toBe('front')
    expect(chart.editor.pick(100, 311)?.drawing.id).toBe('near')
    expect(chart.editor.pick(100, 350)).toBe(null)
    // A finger is wider.
    expect(chart.editor.pick(100, 323)).toBe(null)
    expect(chart.editor.pick(100, 323, 2)?.drawing.id).toBe('near')
  })

  test('one that cannot be drawn is not in the way', () => {
    const chart = createChart()
    const broken = { ...line(chart), id: 'broken', points: null }
    const good = createDrawing('hline', [at(chart, 300, 300)], { id: 'good' })
    chart.store.setDrawings([broken as unknown as DrawingObject, good])
    expect(chart.editor.pick(100, 300)?.drawing.id).toBe('good')
  })
})

describe('the order', () => {
  const three = (chart: Chart): Array<DrawingObject> =>
    ['a', 'b', 'c'].map((id, index) =>
      createDrawing('hline', [at(chart, 300, 200 + index * 60)], { id }),
    )
  const idsOf = (chart: Chart) => chart.editor.layers

  test('] and [ and Alt with the arrows move the selected one', () => {
    const chart = createChart()
    chart.store.setDrawings(three(chart))
    chart.store.setSelectedDrawingId('a')
    chart.press(']')
    expect(idsOf(chart)).toEqual({ behind: [], inFront: ['b', 'c', 'a'] })
    chart.press('ArrowDown', { altKey: true })
    expect(idsOf(chart)).toEqual({ behind: [], inFront: ['b', 'a', 'c'] })
    chart.press('[')
    expect(idsOf(chart)).toEqual({ behind: ['a'], inFront: ['b', 'c'] })
    // The candles are a step of their own.
    chart.press('ArrowUp', { altKey: true })
    expect(idsOf(chart)).toEqual({ behind: [], inFront: ['a', 'b', 'c'] })
    for (let step = 0; step < 4; step += 1) chart.history.undo()
    expect(idsOf(chart)).toEqual({ behind: [], inFront: ['a', 'b', 'c'] })
  })

  test('can be tried before it is chosen', () => {
    const chart = createChart()
    chart.store.setDrawings(three(chart))
    chart.changes.length = 0
    chart.editor.showArranged({ behind: ['c'], inFront: ['b', 'a'] })
    const shown = chart.editor.inHand.arranged ?? []
    expect(shown.map(({ id, behindSeries }) => [id, behindSeries])).toEqual([
      ['c', true],
      ['b', undefined],
      ['a', undefined],
    ])
    expect(chart.changes).toEqual([])
    chart.editor.arrange({ behind: ['c'], inFront: ['b', 'a'] })
    expect(chart.editor.inHand.arranged).toBe(null)
    expect(idsOf(chart)).toEqual({ behind: ['c'], inFront: ['b', 'a'] })
    chart.history.undo()
    expect(idsOf(chart)).toEqual({ behind: [], inFront: ['a', 'b', 'c'] })
  })

  test('a copy lies right in front of its original', () => {
    const chart = createChart()
    chart.store.setDrawings(three(chart))
    const copy = chart.editor.duplicate('a')
    expect(idsOf(chart).inFront).toEqual(['a', copy?.id, 'b', 'c'] as never)
    expect(chart.selectedId()).toBe(copy?.id as string)
    expect(chart.editor.duplicate('nobody')).toBe(null)
  })
})

describe('beside a drawing', () => {
  const SIZE = { width: 400, height: 40 }

  test('there is room, on the plot and off the drawing', () => {
    const chart = withOne(line)
    const [{ id }] = chart.drawings()
    const room = chart.editor.roomBeside({ id, ...SIZE })
    const box = chart.editor.placeOf(id)?.box
    if (!room || !box) throw new Error('Nothing there')
    expect(room.x).toBeGreaterThanOrEqual(8)
    expect(room.x + SIZE.width).toBeLessThanOrEqual(chart.plot.width - 8)
    const isAbove = room.y + SIZE.height < box.y
    const isBelow = room.y > box.y + box.height
    expect(isAbove || isBelow).toBe(true)
    expect(room.isBelow).toBe(isBelow)
  })

  test('something else of the host stays free', () => {
    const chart = withOne((it) => createDrawing('hline', [at(it, 300, 30)]))
    const [{ id }] = chart.drawings()
    const inset = { top: 60, left: 50 }
    const room = chart.editor.roomBeside({ id, ...SIZE, inset })
    expect(room?.isBelow).toBe(true)
    expect(room?.x).toBeGreaterThanOrEqual(58)
  })

  test('a drawing that is out of sight has no place', () => {
    const chart = withOne(line)
    const [{ id }] = chart.drawings()
    chart.store.setViewport({ startIndex: 0, endIndex: 40 })
    expect(chart.editor.placeOf(id)?.box).toBe(null)
    expect(chart.editor.roomBeside({ id, ...SIZE })).toBe(null)
    chart.store.patchDrawing(id, { visible: false })
    expect(chart.editor.placeOf(id)).toBe(null)
  })

  test('the words have a place before there are any', () => {
    const chart = withOne((it) => createDrawing('hline', [at(it, 300, 300)]))
    const [{ id }] = chart.drawings()
    const words = chart.editor.placeOf(id)?.words
    expect(words?.text).toBe('')
    expect(words?.height).toBeGreaterThan(10)
  })

  test('a double click on a level asks for its name', () => {
    const chart = withOne((it) => createDrawing('hline', [at(it, 300, 300)]))
    const { startIndex } = chart.view()
    chart.click(200, 300)
    chart.click(200, 300)
    expect(chart.heard('drawingWordsRequest')).toEqual({
      drawingId: chart.drawings()[0].id,
      text: '',
      isNew: false,
    })
    expect(chart.view().startIndex).toBe(startIndex)
  })
})
