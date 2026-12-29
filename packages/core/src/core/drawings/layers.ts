import type { DrawingLayers, DrawingObject, DrawingStep } from '../../types'

/** Stands among the drawings for the candles they are in front of or behind. */
const CANDLES = Symbol('candles')

type Row = DrawingObject | typeof CANDLES

/** From the back to the front, with the candles in between. */
const rowsOf = (drawings: Array<DrawingObject>): Array<Row> => [
  ...drawings.filter((drawing) => drawing.behindSeries),
  CANDLES,
  ...drawings.filter((drawing) => !drawing.behindSeries),
]

const withLayer = (
  drawing: DrawingObject,
  isBehind: boolean,
): DrawingObject => {
  if (Boolean(drawing.behindSeries) === isBehind) return drawing
  if (isBehind) return { ...drawing, behindSeries: true }
  const { behindSeries: _, ...inFront } = drawing
  return inFront as DrawingObject
}

const fromRows = (rows: Array<Row>): Array<DrawingObject> => {
  const candles = rows.indexOf(CANDLES)
  return rows.flatMap((row, index) =>
    row === CANDLES ? [] : [withLayer(row, index < candles)],
  )
}

/** The same drawings, or a new list when one is somewhere else now. */
const ifChanged = (
  before: Array<DrawingObject>,
  after: Array<DrawingObject>,
): Array<DrawingObject> =>
  after.length === before.length &&
  after.every((drawing, index) => drawing === before[index])
    ? before
    : after

/** Which drawings are behind the candles and which in front, back to front. */
export const layersOf = (drawings: Array<DrawingObject>): DrawingLayers => ({
  behind: drawings.filter((item) => item.behindSeries).map(({ id }) => id),
  inFront: drawings.filter((item) => !item.behindSeries).map(({ id }) => id),
})

/**
 * The drawings in another order. One that is in neither list stays on its side
 * of the candles, in front of those that are.
 */
export const arrangeDrawings = (
  drawings: Array<DrawingObject>,
  { behind, inFront }: DrawingLayers,
): Array<DrawingObject> => {
  const known = new Map(drawings.map((drawing) => [drawing.id, drawing]))
  const take = (ids: Array<string>): Array<DrawingObject> =>
    ids.flatMap((id) => {
      const drawing = known.get(id)
      known.delete(id)
      return drawing ? [drawing] : []
    })
  const back = take(behind)
  const front = take(inFront)
  const rest = [...known.values()]
  return ifChanged(
    drawings,
    fromRows([
      ...back,
      ...rest.filter((drawing) => drawing.behindSeries),
      CANDLES,
      ...front,
      ...rest.filter((drawing) => !drawing.behindSeries),
    ]),
  )
}

/**
 * One drawing further to the front or to the back. The candles are a step of
 * their own: from right in front of them it goes right behind them.
 */
export const stepDrawing = (
  drawings: Array<DrawingObject>,
  id: string,
  to: DrawingStep,
): Array<DrawingObject> => {
  const rows = rowsOf(drawings)
  const from = rows.findIndex((row) => row !== CANDLES && row.id === id)
  if (from === -1) return drawings
  const last = rows.length - 1
  const goal = { front: last, back: 0, forward: from + 1, backward: from - 1 }
  const [row] = rows.splice(from, 1)
  rows.splice(Math.max(0, Math.min(last, goal[to])), 0, row)
  return ifChanged(drawings, fromRows(rows))
}
