import type { PathShapePreset } from '../../types'

/**
 * The shapes that come with the chart, each in a box of 100 by 100. They touch
 * all four sides of it: the handles of a drawing are on its corners.
 */
export type PathShapeDef = {
  /** SVG path `d` attribute, normalized to a 0–100 coordinate space. */
  d: string
  /** Whether the shape should be filled by default. */
  defaultFill: boolean
}

const SHAPE_CATALOG: Record<PathShapePreset, PathShapeDef> = {
  triangle: {
    d: 'M50 0 L100 100 L0 100 Z',
    defaultFill: false,
  },
  diamond: {
    d: 'M50 0 L100 50 L50 100 L0 50 Z',
    defaultFill: false,
  },
  star: {
    d: 'M50 0 L63 36.5 L100 38.2 L71 62.5 L80.9 100 L50 78.5 L19.1 100 L29 62.5 L0 38.2 L37 36.5 Z',
    defaultFill: false,
  },
  hexagon: {
    d: 'M25 0 L75 0 L100 50 L75 100 L25 100 L0 50 Z',
    defaultFill: false,
  },
  pentagon: {
    d: 'M50 0 L100 38.2 L80.9 100 L19.1 100 L0 38.2 Z',
    defaultFill: false,
  },
  cross: {
    d: 'M33 0 L67 0 L67 33 L100 33 L100 67 L67 67 L67 100 L33 100 L33 67 L0 67 L0 33 L33 33 Z',
    defaultFill: false,
  },
  heart: {
    d: 'M50 100 C19 73 0 50 0 30 C0 14 12 0 27 0 C38 0 46 7 50 18 C54 7 62 0 73 0 C88 0 100 14 100 30 C100 50 81 73 50 100 Z',
    defaultFill: true,
  },
  flag: {
    d: 'M0 100 L0 0 L100 25 L0 50',
    defaultFill: false,
  },
  checkmark: {
    d: 'M0 56 L35 100 L100 0',
    defaultFill: false,
  },
  xmark: {
    d: 'M0 0 L100 100 M100 0 L0 100',
    defaultFill: false,
  },
}

/** Resolve path data from a preset name or raw d string. */
export const resolvePathData = (
  preset?: PathShapePreset,
  pathData?: string,
): PathShapeDef | null => {
  if (preset && preset in SHAPE_CATALOG) {
    return SHAPE_CATALOG[preset]
  }
  if (pathData) {
    return { d: pathData, defaultFill: false }
  }
  return null
}

/** Parse an SVG path string into a Path2D, scaled to fit a bounding box. */
export const createScaledPath2D = (
  d: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Path2D => {
  // The catalog paths use 0–100 coordinate space.
  // We create a transformed path via SVG matrix transform.
  const sx = w / 100
  const sy = h / 100
  const matrix = new DOMMatrix([sx, 0, 0, sy, x, y])
  const source = new Path2D(d)
  const scaled = new Path2D()
  scaled.addPath(source, matrix)
  return scaled
}

export const getPresetNames = (): Array<PathShapePreset> =>
  Object.keys(SHAPE_CATALOG) as Array<PathShapePreset>

export const getShapeDef = (
  preset: PathShapePreset,
): PathShapeDef | undefined => SHAPE_CATALOG[preset]
