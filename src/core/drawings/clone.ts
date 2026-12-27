import type { DrawingObject, DrawingPoint } from '../../types'

export const cloneDrawing = (drawing: DrawingObject): DrawingObject => {
  // Use Record to avoid union narrowing issues with spread
  const obj = drawing as Record<string, unknown>
  const clone = { ...obj }
  if (Array.isArray(obj.points)) {
    clone.points = (obj.points as Array<DrawingPoint>).map((p) => ({ ...p }))
  }
  if (obj.point && typeof obj.point === 'object' && !Array.isArray(obj.point)) {
    const pt = obj.point as DrawingPoint
    clone.point = { ts: pt.ts, price: pt.price }
  }
  return clone as DrawingObject
}

export const cloneDrawings = (
  drawings: Array<DrawingObject>,
): Array<DrawingObject> => drawings.map((drawing) => cloneDrawing(drawing))
