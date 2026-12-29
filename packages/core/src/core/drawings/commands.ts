import type { DrawingObject } from '../../types'

export const findDrawingById = (
  drawings: Array<DrawingObject>,
  id: string | null,
): DrawingObject | null =>
  id === null ? null : (drawings.find((drawing) => drawing.id === id) ?? null)

/** A drawing right in front of another one, or in front of all. */
export const insertDrawing = (
  drawings: Array<DrawingObject>,
  drawing: DrawingObject,
  afterId?: string,
): Array<DrawingObject> => {
  const index = drawings.findIndex(({ id }) => id === afterId)
  return index === -1
    ? [...drawings, drawing]
    : [...drawings.slice(0, index + 1), drawing, ...drawings.slice(index + 1)]
}

export const upsertDrawing = (
  drawings: Array<DrawingObject>,
  drawing: DrawingObject,
): Array<DrawingObject> => {
  const index = drawings.findIndex((item) => item.id === drawing.id)

  if (index === -1) {
    return [...drawings, drawing]
  }

  const next = drawings.slice()
  next[index] = drawing
  return next
}

export const patchDrawing = (
  drawings: Array<DrawingObject>,
  id: string,
  patch: Partial<DrawingObject>,
): Array<DrawingObject> => {
  return drawings.map((drawing) => {
    if (drawing.id !== id) {
      return drawing
    }

    return {
      ...drawing,
      ...patch,
    } as DrawingObject
  })
}

export const removeDrawing = (
  drawings: Array<DrawingObject>,
  id: string,
): Array<DrawingObject> => {
  return drawings.filter((drawing) => drawing.id !== id)
}

export const clearDrawings = (): Array<DrawingObject> => []
