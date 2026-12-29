import { beyond, lineThrough } from './path'
import type { Box, Path, Place } from './path'
import type { DrawingWriter } from './writer'
import type {
  ChartBar,
  DrawingHandle,
  DrawingObject,
  DrawingPoint,
  LineStyleType,
} from '../../types'

/** A colour that is not the drawing's own. `ink` is the one of plain words. */
export type FigureColor = 'up' | 'down' | 'ink'

/** `helper` is the fine dotted line that only explains another one. */
export type FigureDash = LineStyleType | 'helper'

export type FigureFill = { path: Path; opacity: number; color?: FigureColor }

export type FigureLine = {
  path: Path
  width: number
  opacity: number
  dash: FigureDash
  /** An edge in the colour of the background, to be seen on candles. */
  isLifted: boolean
  color?: FigureColor
  /** A wide marker: no edge, and seen through. */
  isMarker?: boolean
}

export type FigureTagLook =
  /** Words on the background of the chart. */
  | 'plain'
  /** Smaller, for a row of them. */
  | 'level'
  /** Filled, for the one that matters. */
  | 'solid'
  /** The name somebody gave the drawing. */
  | 'name'
  /** A letter or a number on a point. */
  | 'badge'
  | 'soft badge'
  /** Two lines on a card. */
  | 'card'
  /** What somebody wrote. */
  | 'words'
  | 'speech'

export type FigureText = {
  text: string
  tone?: 'strong' | 'quiet' | 'word' | 'up' | 'down'
}

export type FigureTag = Place & {
  look: FigureTagLook
  /** One line, or two on a card. */
  lines: Array<Array<FigureText>>
  /** Which side of the tag stands at x. */
  align: 'left' | 'center' | 'right'
  /** It goes no further to the right than this: it moves in instead. */
  edge?: number
  /** Whether the tag is above y, around it or below it. */
  rise: 'above' | 'middle' | 'below'
  color?: FigureColor
  /** The corner of a card or a speech bubble that points at something. */
  corner?: 'bottom left' | 'bottom right' | 'top left' | 'top right'
  size?: number
}

/** What a drawing looks like at one moment, in pixels of the plot. */
export type DrawingFigure = {
  fills: Array<FigureFill>
  lines: Array<FigureLine>
  dots: Array<Place & { radius: number }>
  tags: Array<FigureTag>
  /** The tag somebody can write in. It is here also while there is nothing. */
  words: FigureTag | null
  handles: Array<DrawingHandle>
  /** Lines and shapes that can be taken hold of. */
  grips: Array<Path>
  /** One that can be taken hold of anywhere inside. */
  area: Box | null
  /** Prices and moments it stays on: they get a tag on the axis. */
  prices: Array<{ price: number; color?: FigureColor }>
  times: Array<number>
  /** From where to where it reaches. Shown on both axes while selected. */
  reach: Array<DrawingPoint>
}

export type FigureView = {
  bars: Array<ChartBar>
  width: number
  height: number
  toX: (ts: number) => number
  toY: (price: number) => number
  /** The same for a line drawn by hand, which goes through a bar as well. */
  toXInside?: (ts: number) => number
  writer: DrawingWriter
  isSelected: boolean
}

/** A point of a drawing, and where that is. */
export type Spot = Place & DrawingPoint

type LineLook = Partial<Omit<FigureLine, 'path'>> & {
  /** False for what only explains: nobody means to take hold of it. */
  isGrip?: boolean
}

type TagLook = Partial<Omit<FigureTag, 'x' | 'y' | 'lines'>>

const tagAt = (
  { x, y }: Place,
  lines: string | Array<Array<FigureText>>,
  look: TagLook = {},
): FigureTag => ({
  look: 'plain',
  align: 'left',
  rise: 'middle',
  ...look,
  lines: typeof lines === 'string' ? [[{ text: lines }]] : lines,
  x,
  y,
})

/** Puts a figure together. Every built-in tool is drawn with one of these. */
export class Pen {
  readonly figure: DrawingFigure = {
    fills: [],
    lines: [],
    dots: [],
    tags: [],
    words: null,
    handles: [],
    grips: [],
    area: null,
    prices: [],
    times: [],
    reach: [],
  }

  /** The width somebody chose. */
  readonly width: number

  constructor(
    readonly view: FigureView,
    private readonly drawing: DrawingObject,
  ) {
    this.width = Math.max(0.5, drawing.lineWidth)
  }

  spot(point: DrawingPoint): Spot {
    return {
      ts: point.ts,
      price: point.price,
      x: this.view.toX(point.ts),
      y: this.view.toY(point.price),
    }
  }

  /** A point of a line drawn by hand. */
  spotInside(point: DrawingPoint): Spot {
    const { toXInside } = this.view
    const spot = this.spot(point)
    return toXInside ? { ...spot, x: toXInside(point.ts) } : spot
  }

  line(path: Path, { isGrip = true, ...look }: LineLook = {}): void {
    this.figure.lines.push({
      width: this.width,
      opacity: 1,
      dash: this.drawing.lineStyle ?? 'solid',
      isLifted: true,
      ...look,
      path,
    })
    if (isGrip) this.figure.grips.push(path)
  }

  segment(a: Place, b: Place, look?: LineLook): void {
    this.line(lineThrough(a, b), look)
  }

  /** From `from` through `through` and on to the end of the plot. */
  onward(from: Place, through: Place, look?: LineLook): void {
    if (from.x === through.x && from.y === through.y) return
    const { width, height } = this.view
    this.segment(through, beyond(from, through, (width + height) * 3), look)
  }

  /** A fine dotted line that explains another one. */
  helper(path: Path, look?: LineLook): void {
    this.line(path, {
      width: 1.5,
      opacity: 0.8,
      dash: 'helper',
      isLifted: false,
      isGrip: false,
      ...look,
    })
  }

  fill(path: Path, opacity: number, color?: FigureColor): void {
    // Whoever chooses how dense it is means the shading as a whole.
    const { fillOpacity } = this.drawing
    const share = fillOpacity === undefined ? 1 : fillOpacity / 0.14
    this.figure.fills.push({
      path,
      opacity: Math.min(1, opacity * share),
      color,
    })
  }

  /** A closed shape: its line and its shading. */
  shape(path: Path, opacity = 0.14): void {
    this.fill(path, opacity)
    this.line(path)
  }

  dot({ x, y }: Place, radius = 3.5): void {
    this.figure.dots.push({ x, y, radius })
  }

  tag(at: Place, lines: string | Array<Array<FigureText>>, look?: TagLook): void {
    this.figure.tags.push(tagAt(at, lines, look))
  }

  /**
   * The name of a level, behind its right end. Where the plot ends before the
   * name does, it stands on the level, for as long as any of that is in view.
   */
  levelTag(
    start: number,
    end: Place,
    lines: string | Array<Array<FigureText>>,
  ): void {
    const { width } = this.view
    this.tag({ x: end.x + 6, y: end.y }, lines, {
      look: 'level',
      ...(start < width && { edge: width - 2 }),
    })
  }

  /** What somebody wrote, a row for every line of it. */
  words(at: Place, content: string, look: TagLook): void {
    const words = tagAt(
      at,
      content.split('\n').map((text) => [{ text }]),
      look,
    )
    this.figure.words = words
    if (content) this.figure.tags.push(words)
  }

  /** The name somebody gave the drawing, if there is one. */
  name(at: Place, look?: Omit<TagLook, 'look'>): void {
    this.words(at, this.drawing.label?.trim() ?? '', { ...look, look: 'name' })
  }

  /** A letter beside a point, on the side the line does not come from. */
  badge(
    { x, y }: Place,
    text: string,
    isAbove: boolean,
    look: 'badge' | 'soft badge' = 'badge',
  ): void {
    const distance = this.view.isSelected ? 20 : 17
    this.tag({ x, y: y + (isAbove ? -distance : distance) }, text, {
      look,
      align: 'center',
    })
  }

  handle(id: string, { x, y }: Place, moves?: 'price' | 'time'): void {
    this.figure.handles.push(moves ? { id, x, y, moves } : { id, x, y })
  }

  /** The two ends of a drawing of two points. */
  ends(a: Place, b: Place): void {
    this.handle('start', a)
    this.handle('end', b)
  }

  /** The corners of a box, and its sides where there is room. */
  corners(a: Place, b: Place): void {
    this.ends(a, b)
    this.handle('corner x', { x: b.x, y: a.y })
    this.handle('corner y', { x: a.x, y: b.y })
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    if (Math.abs(b.x - a.x) > 46) {
      this.handle('side start', { x, y: a.y }, 'price')
      this.handle('side end', { x, y: b.y }, 'price')
    }
    if (Math.abs(b.y - a.y) > 46) {
      this.handle('edge start', { x: a.x, y }, 'time')
      this.handle('edge end', { x: b.x, y }, 'time')
    }
  }

  points(spots: Array<Place>): void {
    spots.forEach((spot, index) => this.handle(`p${index}`, spot))
  }

  reach(...points: Array<DrawingPoint>): void {
    this.figure.reach.push(...points)
  }
}

/** The two strokes of an arrow's tip. */
export const arrowTip = (tip: Place, angle: number, size: number): Path =>
  lineThrough(
    {
      x: tip.x - size * Math.cos(angle + 0.6),
      y: tip.y - size * Math.sin(angle + 0.6),
    },
    tip,
    {
      x: tip.x - size * Math.cos(angle - 0.6),
      y: tip.y - size * Math.sin(angle - 0.6),
    },
  )

export const angleOf = (a: Place, b: Place): number =>
  Math.atan2(b.y - a.y, b.x - a.x)
