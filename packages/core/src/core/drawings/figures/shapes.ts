import {
  apart,
  boxOf,
  boxPath,
  lineThrough,
  middle,
  ovalPath,
  outline,
  picturePath,
  smoothPath,
} from '../path'
import { resolvePathData } from '../path-shapes'
import type { Pen, Spot } from '../figure'
import type { Place } from '../path'
import type { PathDrawing } from '../../../types'

export const drawRectangle = (pen: Pen, a: Spot, b: Spot): void => {
  const box = boxOf(a, b)
  pen.shape(boxPath(box))
  pen.name({ x: box.x, y: box.y - 7 }, { rise: 'above' })
  pen.corners(a, b)
  pen.reach(a, b)
}

/** The point opposite the first edge: only its distance to it counts. */
export const drawRotatedRectangle = (
  pen: Pen,
  a: Spot,
  b: Spot,
  c?: Spot,
): void => {
  const length = apart(a, b)
  if (!c || length < 0.5) {
    pen.segment(a, b)
    pen.points(c ? [a, b, c] : [a, b])
    return
  }
  const across = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
  const depth = (c.x - a.x) * across.x + (c.y - a.y) * across.y
  const over = ({ x, y }: Place): Place => ({
    x: x + across.x * depth,
    y: y + across.y * depth,
  })
  pen.shape(outline(a, b, over(b), over(a)))
  pen.points([a, b])
  pen.handle('p2', middle(over(a), over(b)))
  pen.reach(a, b, c)
}

export const drawCircle = (pen: Pen, a: Spot, b: Spot): void => {
  const radius = Math.max(2, apart(a, b))
  pen.shape(ovalPath(a, radius, radius))
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawEllipse = (pen: Pen, a: Spot, b: Spot): void => {
  const { width, height } = boxOf(a, b)
  pen.shape(ovalPath(middle(a, b), width / 2, height / 2))
  pen.corners(a, b)
  pen.reach(a, b)
}

/** The ones that have no inside: a tick, a flag, a cross of two strokes. */
const isOpen = (d: string): boolean => !/z\s*$/i.test(d)

export const drawShape = (
  pen: Pen,
  a: Spot,
  b: Spot,
  { preset, pathData, fill }: PathDrawing,
): void => {
  const box = boxOf(a, b)
  const shape = resolvePathData(preset, pathData)
  if (shape && box.width > 0 && box.height > 0) {
    const path = picturePath(shape.d, box)
    // `fill` was for how dense: all of them are shaded now.
    if (!isOpen(shape.d)) pen.fill(path, fill ? 0.24 : 0.14)
    pen.line(path)
  }
  pen.corners(a, b)
  pen.reach(a, b)
}

/** The middle of a bend: half way between its control point and its ends. */
export const topOfBend = (a: Place, control: Place, c: Place): Place =>
  middle(middle(a, c), control)

export const drawArc = (pen: Pen, a: Spot, b: Spot, c?: Spot): void => {
  if (!c) {
    pen.segment(a, b)
    pen.points([a, b])
    return
  }
  pen.line([
    ...lineThrough(a),
    { go: 'bend', cx: b.x, cy: b.y, x: c.x, y: c.y },
  ])
  pen.handle('p0', a)
  pen.handle('p1', topOfBend(a, b, c))
  pen.handle('p2', c)
  pen.reach(a, c)
}

export const drawPolyline = (pen: Pen, spots: Array<Spot>): void => {
  pen.line(lineThrough(...spots))
  pen.points(spots)
  pen.reach(...spots)
}

export const drawBrush = (pen: Pen, spots: Array<Spot>): void => {
  if (spots.length < 2) return
  pen.line(smoothPath(spots), { width: pen.width + 0.5 })
  pen.reach(...spots)
}

export const drawHighlighter = (
  pen: Pen,
  spots: Array<Spot>,
  opacity = 0.34,
): void => {
  if (spots.length < 2) return
  pen.line(smoothPath(spots), {
    opacity,
    dash: 'solid',
    isLifted: false,
    isMarker: true,
  })
  pen.reach(...spots)
}
