/**
 * What the points of a drawing do when somebody makes it, moves it or takes
 * hold of a handle. It is the same for every tool that comes with the chart.
 */

import type {
  DrawingObject,
  DrawingPlot,
  DrawingPoint,
} from '../../types'

/** A position whose stop follows from its target can win this much of it. */
const FIRST_RATIO = 2

type Position = Extract<
  DrawingObject,
  { type: 'long-position' | 'short-position' }
>

const isPosition = (drawing: DrawingObject): drawing is Position =>
  drawing.type === 'long-position' || drawing.type === 'short-position'

/** The points a drawing is made of, however it keeps them. */
export const pointsOf = (drawing: DrawingObject): Array<DrawingPoint> => {
  const { points, point, ts, price } = drawing as {
    points?: unknown
    point?: DrawingPoint
    ts?: number
    price?: number
  }
  if (Array.isArray(points)) return points as Array<DrawingPoint>
  if (point && typeof point === 'object') return [point]
  if (ts === undefined && price === undefined) return []
  return [{ ts: ts ?? NaN, price: price ?? NaN }]
}

/**
 * The target and the stop of a position somebody pulls open. Whichever way they
 * pull, a long stays a long: down is where they want the stop.
 */
const openPosition = (
  drawing: Position,
  [entry, pulled = entry]: Array<DrawingPoint>,
): Position => {
  const way = drawing.type === 'long-position' ? 1 : -1
  const distance = (pulled.price - entry.price) * way
  const reward = distance >= 0 ? distance : -distance * FIRST_RATIO
  return {
    ...drawing,
    points: [entry, { ts: pulled.ts, price: entry.price + reward * way }],
    stop: entry.price - (reward / FIRST_RATIO) * way,
  }
}

/** The same drawing through other points. */
export const throughPoints = (
  drawing: DrawingObject,
  points: Array<DrawingPoint>,
): DrawingObject => {
  if (points.length === 0) return drawing
  if (isPosition(drawing)) return openPosition(drawing, points)
  const [first] = points
  switch (drawing.type) {
    case 'hline':
      return { ...drawing, price: first.price }
    case 'vline':
      return { ...drawing, ts: first.ts }
    case 'hray':
      return { ...drawing, ts: first.ts, price: first.price }
    case 'text':
    case 'crossline':
    case 'anchored-vwap':
      return { ...drawing, point: first }
    default:
      return { ...drawing, points } as DrawingObject
  }
}

/** The whole drawing somewhere else: every point goes where `place` says. */
export const placeDrawing = (
  drawing: DrawingObject,
  place: (point: DrawingPoint) => DrawingPoint,
): DrawingObject => {
  if (isPosition(drawing)) {
    const [entry, target] = drawing.points
    const { stop } = drawing
    return {
      ...drawing,
      points: [place(entry), place(target)],
      ...(stop !== undefined && {
        stop: place({ ts: entry.ts, price: stop }).price,
      }),
    }
  }
  return throughPoints(drawing, pointsOf(drawing).map(place))
}

export const shiftDrawing = (
  drawing: DrawingObject,
  deltaTs: number,
  deltaPrice: number,
): DrawingObject =>
  placeDrawing(drawing, ({ ts, price }) => ({
    ts: ts + deltaTs,
    price: price + deltaPrice,
  }))

const resizePosition = (
  drawing: Position,
  handleId: string,
  { ts, price }: DrawingPoint,
): Position => {
  const [entry, target] = drawing.points
  const { stop } = drawing
  const isLong = drawing.type === 'long-position'
  // The target stays on its side of the entry, and the stop on the other.
  const above = (limit: number, value: number): number =>
    isLong ? Math.max(limit, value) : Math.min(limit, value)
  const below = (limit: number, value: number): number =>
    isLong ? Math.min(limit, value) : Math.max(limit, value)
  const isMirrored = target.ts < entry.ts

  switch (handleId) {
    case 'target':
      return {
        ...drawing,
        points: [entry, { ...target, price: above(entry.price, price) }],
      }
    case 'stop':
      return { ...drawing, stop: below(entry.price, price) }
    case 'entry': {
      const under = below(target.price, price)
      return {
        ...drawing,
        points: [
          { ...entry, price: stop === undefined ? under : above(stop, under) },
          target,
        ],
      }
    }
    case 'from':
    case 'until':
      return (handleId === 'from') === isMirrored
        ? { ...drawing, points: [entry, { ...target, ts }] }
        : { ...drawing, points: [{ ...entry, ts }, target] }
    case 'start':
      return { ...drawing, points: [{ ts, price }, target] }
    default:
      return { ...drawing, points: [entry, { ts, price }] }
  }
}

/** What each handle of a box takes along, of the first and the second point. */
const BOX_HANDLES: Record<
  string,
  (a: DrawingPoint, b: DrawingPoint, at: DrawingPoint) => [
    DrawingPoint,
    DrawingPoint,
  ]
> = {
  start: (_, b, at) => [at, b],
  end: (a, _, at) => [a, at],
  'corner x': (a, b, { ts, price }) => [
    { ...a, price },
    { ...b, ts },
  ],
  'corner y': (a, b, { ts, price }) => [
    { ...a, ts },
    { ...b, price },
  ],
  'side start': (a, b, { price }) => [{ ...a, price }, b],
  'side end': (a, b, { price }) => [a, { ...b, price }],
  'edge start': (a, b, { ts }) => [{ ...a, ts }, b],
  'edge end': (a, b, { ts }) => [a, { ...b, ts }],
}

/** An arc is taken by its top. Its control point is twice as far out. */
const controlFor = (
  [a, , c]: Array<DrawingPoint>,
  top: DrawingPoint,
  plot?: DrawingPlot,
): DrawingPoint => {
  if (!plot) {
    return {
      ts: 2 * top.ts - (a.ts + c.ts) / 2,
      price: 2 * top.price - (a.price + c.price) / 2,
    }
  }
  const { toX, toY, toPoint } = plot
  return toPoint(
    2 * toX(top.ts) - (toX(a.ts) + toX(c.ts)) / 2,
    2 * toY(top.price) - (toY(a.price) + toY(c.price)) / 2,
  )
}

export const resizeDrawing = (
  drawing: DrawingObject,
  handleId: string,
  point: DrawingPoint,
  plot?: DrawingPlot,
): DrawingObject => {
  if (isPosition(drawing)) return resizePosition(drawing, handleId, point)

  const points = pointsOf(drawing)
  const index = /^p(\d+)$/.exec(handleId)?.[1]
  if (index !== undefined) {
    const which = Number(index)
    if (which >= points.length) return drawing
    const at =
      drawing.type === 'arc' && which === 1
        ? controlFor(points, point, plot)
        : point
    return throughPoints(
      drawing,
      points.map((before, i) => (i === which ? at : before)),
    )
  }
  if (points.length < 2) return throughPoints(drawing, [point])

  // The middle of a circle takes the circle along.
  if (drawing.type === 'circle' && handleId === 'start') {
    const [middle, edge] = points
    return throughPoints(drawing, [
      point,
      {
        ts: edge.ts + point.ts - middle.ts,
        price: edge.price + point.price - middle.price,
      },
    ])
  }
  const move = BOX_HANDLES[handleId] as
    | (typeof BOX_HANDLES)[string]
    | undefined
  return move
    ? throughPoints(drawing, move(points[0], points[1], point))
    : drawing
}
