import { distanceToBox, distanceToPath } from './path'
import { measureAnywhere, placeTag } from './tag-layout'
import type { DrawingFigure, FigureTag } from './figure'
import type { Place } from './path'
import type { TagFonts } from './tag-layout'

const PLAIN_FONTS: TagFonts = { numbers: 'monospace', words: 'sans-serif' }

/** Words that are the drawing, and not only a label on it. */
const canBeHeld = ({ look }: FigureTag): boolean =>
  look === 'words' || look === 'speech' || look === 'name' || look === 'card'

/**
 * How far a place is from a drawing. 0 on its words and inside what can be
 * taken hold of anywhere, but a line that is really there wins over both.
 */
export const distanceToFigure = (
  figure: DrawingFigure,
  place: Place,
  fonts = PLAIN_FONTS,
): number => {
  let nearest = Infinity
  for (const path of figure.grips) {
    nearest = Math.min(nearest, distanceToPath(place, path))
  }
  for (const { width, isMarker, path } of figure.lines) {
    if (!isMarker) continue
    nearest = Math.min(
      nearest,
      Math.max(0, distanceToPath(place, path) - width / 2),
    )
  }
  for (const tag of figure.tags) {
    if (!canBeHeld(tag)) continue
    const { box } = placeTag(tag, fonts, measureAnywhere)
    nearest = Math.min(nearest, distanceToBox(place, box))
  }
  // Inside a plan or a measurement there are candles, and other drawings.
  if (figure.area && distanceToBox(place, figure.area) === 0) {
    nearest = Math.min(nearest, INSIDE)
  }
  return nearest
}

/** Inside something counts, but anything that is really there counts more. */
const INSIDE = 6
