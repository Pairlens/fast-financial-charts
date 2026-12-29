import { BUILT_IN_TOOLS } from './built-in'
import { DEFAULT_DRAWING_LINE_WIDTH } from './models'
import { throughPoints } from './shape'
import type { BuiltInTool } from './built-in'
import type {
  DrawingCreateContext,
  DrawingObject,
  DrawingPoint,
  PathShapePreset,
} from '../../types'

/** As many points as the drawing needs, all of them at the first. */
const firstPoints = (
  count: number,
  point: DrawingPoint,
): Array<DrawingPoint> => {
  if (count === -1 || count === 1) return [point]
  return count === 3 ? [point, point, point] : [point, point]
}

/** A new drawing of one of our tools, before it has a size. */
export const createAt = (
  type: BuiltInTool,
  { id, point, seriesId, meta }: DrawingCreateContext,
): DrawingObject => {
  const { color, extras, lineWidth, points } = BUILT_IN_TOOLS[type]
  const drawing = {
    ...extras,
    id,
    type,
    color,
    lineWidth: lineWidth ?? DEFAULT_DRAWING_LINE_WIDTH,
    visible: true,
    seriesId,
    ...(type === 'path' && {
      preset: (meta?.preset as PathShapePreset | undefined) ?? 'triangle',
    }),
  } as unknown as DrawingObject
  return throughPoints(drawing, firstPoints(points, point))
}

/**
 * The drawing somebody would make with a tool and a click on each of these
 * points, with the colours and settings of a new one. `more` changes those: a
 * `preset` for a shape, the `content` of a text.
 */
export const createDrawing = (
  type: BuiltInTool,
  points: Array<DrawingPoint>,
  more: Record<string, unknown> = {},
): DrawingObject => {
  if (points.length === 0) throw new Error(`A ${type} needs a point`)
  const drawing = createAt(type, {
    id: `draw_${Math.random().toString(36).slice(2, 10)}`,
    point: points[0],
  })
  return { ...throughPoints(drawing, points), ...more } as DrawingObject
}
