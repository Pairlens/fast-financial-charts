import type { DrawingObject } from '../../../types'

export const findDrawingById = (
  drawings: Array<DrawingObject>,
  id: string | null,
): DrawingObject | null => {
  if (!id) {
    return null
  }

  return drawings.find((drawing) => drawing.id === id) ?? null
}
