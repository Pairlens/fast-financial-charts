import { fade } from '../render/color'
import { inkOn, legible } from '../render/legible'
import { textWidth } from '../render/text-width'
import { apart, clipLine, tracePath } from './path'
import { createScaledPath2D } from './path-shapes'
import { placeTag } from './tag-layout'
import type { Box, Path } from './path'
import type {
  DrawingFigure,
  FigureColor,
  FigureDash,
  FigureLine,
  FigureTag,
  FigureText,
} from './figure'
import type { PlacedTag, TagFonts } from './tag-layout'
import type {
  ChartTheme,
  DrawingHandle,
  DrawingMark,
  DrawingObject,
} from '../../types'

/** The colours and faces a drawing is painted with. */
export type FigurePaint = {
  /** As somebody picked it: for what is filled. */
  hue: string
  /** The same where it can be seen: for lines, and for words. */
  line: string
  text: string
  /** What is written on the hue. */
  onHue: string
  fill: string
  ground: string
  up: string
  down: string
  ink: string
  card: string
  quiet: string
  fonts: TagFonts
}

export type FigureState = {
  /** Behind the candles a line has nothing to stand out from. */
  isBehind?: boolean
  isSelected?: boolean
  isHovered?: boolean
  /** One that is only shown, and not there yet. */
  isGhost?: boolean
}

/** Behind the candles there is nothing to stand out from. */
const EDGE = 3.5

const DASHES: Record<FigureDash, Array<number>> = {
  solid: [],
  dashed: [8, 7],
  dotted: [0.1, 6.5],
  helper: [0.1, 5.25],
}

export const paintOf = (
  drawing: DrawingObject,
  theme: ChartTheme,
): FigurePaint => {
  const ground = theme.background
  const { color } = drawing
  return {
    hue: color,
    line: legible(color, ground, 'line'),
    text: legible(color, ground, 'text'),
    onHue: inkOn(color),
    fill: drawing.fillColor ?? color,
    ground,
    up: theme.drawingUp ?? theme.upCandle,
    down: theme.drawingDown ?? theme.downCandle,
    ink: theme.hudText,
    card: theme.hudBg,
    quiet: theme.axisText,
    fonts: {
      numbers: theme.fontFamilyMono,
      words: theme.fontFamilyLabel ?? theme.fontFamilyMono,
    },
  }
}

const trace = (ctx: CanvasRenderingContext2D, path: Path): void => {
  ctx.beginPath()
  tracePath(ctx, path)
}

/** What a browser has to draw by itself. */
const pictureOf = (path: Path): Path2D | null => {
  const [first] = path
  if (first?.go !== 'picture') return null
  const { x, y, width, height } = first.box
  return createScaledPath2D(first.d, x, y, width, height)
}

export const paintFills = (
  ctx: CanvasRenderingContext2D,
  { fills }: DrawingFigure,
  paint: FigurePaint,
): void => {
  for (const { path, opacity, color } of fills) {
    ctx.fillStyle = fade(color ? paint[color] : paint.fill, opacity)
    const picture = pictureOf(path)
    if (picture) {
      ctx.fill(picture)
      continue
    }
    trace(ctx, path)
    ctx.fill()
  }
}

const stroke = (ctx: CanvasRenderingContext2D, path: Path): void => {
  const picture = pictureOf(path)
  if (picture) {
    ctx.stroke(picture)
    return
  }
  trace(ctx, path)
  ctx.stroke()
}

/**
 * Dashes of a line that goes far beyond the plot take a browser longer than
 * the rest of the chart. Only the part that can be seen gets any, and they
 * start where they would have been.
 */
const strokeDashed = (
  ctx: CanvasRenderingContext2D,
  path: Path,
  plot: Box | null,
): void => {
  const [a, b] = path
  if (!plot || path.length !== 2 || a.go !== 'to' || b.go !== 'line') {
    stroke(ctx, path)
    return
  }
  const seen = clipLine(a, b, plot)
  if (!seen) return
  ctx.lineDashOffset = apart(a, seen.from)
  stroke(ctx, [
    { go: 'to', ...seen.from },
    { go: 'line', ...seen.to },
  ])
  ctx.lineDashOffset = 0
}

const lineColor = (line: FigureLine, paint: FigurePaint): string => {
  if (!line.color) return line.isMarker ? paint.hue : paint.line
  return line.color === 'ink'
    ? paint.ink
    : legible(paint[line.color], paint.ground, 'line')
}

export const paintLines = (
  ctx: CanvasRenderingContext2D,
  { lines, dots }: DrawingFigure,
  paint: FigurePaint,
  { isBehind = false, isHovered = false }: FigureState = {},
  /** The plot, for lines that go on beyond it. */
  plot: Box | null = null,
): void => {
  const more = isHovered ? 0.75 : 0
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // All the edges first: where two lines meet, neither cuts the other.
  ctx.setLineDash([])
  for (const { isLifted, opacity, path, width } of isBehind ? [] : lines) {
    if (!isLifted) continue
    ctx.strokeStyle = fade(paint.ground, 0.92 * Math.min(1, opacity + 0.15))
    ctx.lineWidth = width + more + EDGE
    stroke(ctx, path)
  }
  for (const line of lines) {
    ctx.strokeStyle = fade(lineColor(line, paint), line.opacity)
    ctx.lineWidth = line.width + (line.isMarker ? 0 : more)
    ctx.setLineDash(DASHES[line.dash])
    if (line.dash === 'solid') stroke(ctx, line.path)
    else strokeDashed(ctx, line.path, plot)
  }
  ctx.setLineDash([])

  for (const { x, y, radius } of dots) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = paint.line
    ctx.fill()
    ctx.strokeStyle = paint.ground
    ctx.lineWidth = 1.75
    ctx.stroke()
  }
}

/** The corner of a card that points at something is the sharp one. */
const cornersOf = ({ tag, radius }: PlacedTag): Array<number> => {
  const sharp = tag.look === 'card' ? 3 : 2
  const corner =
    tag.corner ??
    (tag.look === 'card' && tag.align !== 'center'
      ? tag.align === 'left'
        ? 'bottom left'
        : 'bottom right'
      : null)
  return (
    ['top left', 'top right', 'bottom right', 'bottom left'] as const
  ).map((name) => (name === corner ? sharp : radius))
}

const textColor = (
  { tone }: FigureText,
  tag: FigureTag,
  isSolid: boolean,
  paint: FigurePaint,
): string => {
  if (isSolid) return tag.color === 'ink' ? paint.ground : paint.onHue
  const isCard = tag.look === 'card'
  const under = isCard ? paint.card : paint.ground
  const money: FigureColor | undefined =
    tone === 'up' || tone === 'down' ? tone : tag.color
  if (money === 'up' || money === 'down') {
    return legible(paint[money], under, 'text')
  }
  if (isCard) return tone === 'strong' ? paint.ink : paint.quiet
  return paint.text
}

const isFilled = (tag: FigureTag, state: FigureState): boolean => {
  switch (tag.look) {
    case 'solid':
    case 'badge':
    case 'speech':
      return true
    case 'name':
      return Boolean(state.isSelected || state.isHovered)
    default:
      return false
  }
}

/** What is behind a tag, and the colour of its words. */
export const tagColors = (
  tag: FigureTag,
  paint: FigurePaint,
  state: FigureState = {},
): { color: string; background: string } => {
  const isSolid = isFilled(tag, state)
  return {
    color: textColor({ text: '' }, tag, isSolid, paint),
    background: isSolid
      ? tag.color === 'ink'
        ? paint.ink
        : paint.hue
      : tag.look === 'card'
        ? paint.card
        : paint.ground,
  }
}

export const paintTags = (
  ctx: CanvasRenderingContext2D,
  { tags }: DrawingFigure,
  paint: FigurePaint,
  state: FigureState = {},
): void => {
  const measure = (text: string, font: string): number =>
    textWidth(ctx, text, font)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  for (const tag of tags) {
    const placed = placeTag(tag, paint.fonts, measure)
    const { x, y, width, height } = placed.box
    const isSolid = isFilled(tag, state)
    const isBadge = tag.look === 'badge' || tag.look === 'soft badge'

    if (isBadge) {
      // A ring, so that a letter on a candle is still a letter.
      ctx.fillStyle = paint.ground
      ctx.beginPath()
      ctx.roundRect(x - 2, y - 2, width + 4, height + 4, placed.radius + 2)
      ctx.fill()
    }
    ctx.fillStyle = tagColors(tag, paint, state).background
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, cornersOf(placed))
    ctx.fill()
    if (tag.look === 'words' && (state.isSelected || state.isHovered)) {
      ctx.strokeStyle = fade(paint.line, state.isSelected ? 1 : 0.45)
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(x, y, width, height, placed.radius)
      ctx.stroke()
    }
    if (tag.look === 'soft badge') {
      ctx.strokeStyle = paint.line
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(x + 1, y + 1, width - 2, height - 2, placed.radius - 1)
      ctx.stroke()
    }

    for (const text of placed.texts) {
      ctx.font = text.font
      ctx.fillStyle = textColor(text, tag, isSolid, paint)
      ctx.fillText(text.text, text.x, text.baseline)
    }
  }
}

/** Round, or a small pill that says which way it goes. */
export const paintHandles = (
  ctx: CanvasRenderingContext2D,
  handles: Array<DrawingHandle>,
  paint: Pick<FigurePaint, 'ground' | 'hue' | 'line'>,
  /** The one the pointer is on. */
  heldId: string | null = null,
  /** Larger where a finger has to find them. */
  size = 1,
): void => {
  ctx.setLineDash([])
  ctx.lineWidth = 2.25 * Math.min(size, 1.3)
  for (const { id, x, y, moves } of handles) {
    const isHeld = id === heldId
    ctx.fillStyle = isHeld ? paint.hue : paint.ground
    ctx.strokeStyle = paint.line
    ctx.beginPath()
    if (moves) {
      const width = (moves === 'price' ? 22 : 10) * size
      const height = (moves === 'price' ? 10 : 22) * size
      ctx.roundRect(x - width / 2, y - height / 2, width, height, 5 * size)
    } else {
      ctx.arc(x, y, (isHeld ? 7.5 : 6) * size, 0, Math.PI * 2)
    }
    ctx.fill()
    ctx.stroke()
  }
}

const drawLock = (ctx: CanvasRenderingContext2D): void => {
  ctx.beginPath()
  ctx.roundRect(-3.75, -0.75, 7.5, 5.25, 1.25)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-2.25, -0.75)
  ctx.lineTo(-2.25, -2)
  ctx.arc(0, -2, 2.25, Math.PI, 0)
  ctx.lineTo(2.25, -0.75)
  ctx.stroke()
}

const drawBell = (ctx: CanvasRenderingContext2D): void => {
  ctx.beginPath()
  ctx.moveTo(-4, 2.25)
  ctx.quadraticCurveTo(-2.9, 0.75, -2.9, -1.5)
  ctx.arc(0, -1.5, 2.9, Math.PI, 0)
  ctx.quadraticCurveTo(2.9, 0.75, 4, 2.25)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 3.25, 1.4, 0, Math.PI)
  ctx.fill()
}

/** A small round sign that something about a drawing is not to be seen. */
export const paintMark = (
  ctx: CanvasRenderingContext2D,
  mark: 'lock' | DrawingMark,
  x: number,
  y: number,
  paint: Pick<FigurePaint, 'ground' | 'hue' | 'onHue'>,
): void => {
  ctx.save()
  ctx.translate(x, y)
  ctx.setLineDash([])
  ctx.fillStyle = paint.ground
  ctx.beginPath()
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = paint.hue
  ctx.beginPath()
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = paint.onHue
  ctx.strokeStyle = paint.onHue
  ctx.lineWidth = 1.5
  if (mark === 'lock') drawLock(ctx)
  else drawBell(ctx)
  ctx.restore()
}

/** For whoever calls `render` by hand and has no theme. */
export const plainPaintOf = ({
  color,
  fillColor = color,
}: DrawingObject): FigurePaint => ({
  hue: color,
  line: color,
  text: color,
  onHue: inkOn(color),
  fill: fillColor,
  ground: 'transparent',
  up: '#40c786',
  down: '#e94f55',
  ink: '#8b8b8b',
  card: 'rgba(20, 18, 15, 0.92)',
  quiet: '#a29c94',
  fonts: { numbers: 'monospace', words: 'sans-serif' },
})

/** All of it in one go, without a chart around it. */
export const paintFigure = (
  ctx: CanvasRenderingContext2D,
  figure: DrawingFigure,
  paint: FigurePaint,
): void => {
  ctx.save()
  paintFills(ctx, figure, paint)
  paintLines(ctx, figure, paint)
  paintTags(ctx, figure, paint)
  ctx.restore()
}
