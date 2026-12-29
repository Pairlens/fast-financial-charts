/**
 * A figure while a pen is still busy with it: what is there so far, and where
 * the pen is. Its name first, because that stands where the lines begin. Then
 * the lines and their shading, then what else is written.
 */
import { apart, clipLine, flattenPath, middle } from './path'
import { measureAnywhere, placeTag } from './tag-layout'
import type { DrawingFigure, FigureLine, FigureTag } from './figure'
import type { Box, Path, Place } from './path'
import type { MeasureText, TagFonts } from './tag-layout'

export type PartDrawn = {
  figure: DrawingFigure
  /** Null while there is nothing on the plot to draw. */
  pen: Place | null
}

/** When the lines begin where it has a name, and when they are done. */
const NAME_END = 0.34
const LINES_END = 0.78

/** Of that, the first line. The others are drawn at once. */
const FIRST_LINE = 0.6

/** Written by hand, so letter by letter. A price is there at once. */
const HANDWRITTEN = new Set<FigureTag['look']>(['words', 'speech', 'name'])

const NOWHERE: Place = { x: 0, y: 0 }

/** How far `share` is on its way from one share to another. */
const between = (share: number, from: number, to: number): number =>
  to <= from
    ? Number(share >= to)
    : Math.max(0, Math.min(1, (share - from) / (to - from)))

type Piece = { from: Place; to: Place; length: number }

/** What can be seen of a path, in straight pieces and in the order of a pen. */
const piecesOf = (path: Path, plot: Box): Array<Piece> =>
  flattenPath(path).flatMap((row) =>
    row.slice(1).flatMap((to, index) => {
      const seen = clipLine(row[index], to, plot)
      return seen ? [{ ...seen, length: apart(seen.from, seen.to) }] : []
    }),
  )

const lengthOf = (pieces: Array<Piece>): number =>
  pieces.reduce((sum, { length }) => sum + length, 0)

/** The first part of a path. The pen moves along what can be seen of it. */
export const partOfPath = (
  path: Path,
  share: number,
  plot: Box,
): { path: Path; pen: Place | null } => {
  const pieces = piecesOf(path, plot)
  const total = lengthOf(pieces)
  if (total === 0) return { path: share < 1 ? [] : path, pen: null }
  if (share >= 1) return { path, pen: pieces[pieces.length - 1].to }

  const drawn: Path = []
  let left = total * share
  let pen = pieces[0].from
  let at: Place | null = null
  for (const { from, to, length } of pieces) {
    if (left <= 0) break
    pen = left >= length ? to : middle(from, to, left / length)
    if (at?.x !== from.x || at.y !== from.y) drawn.push({ go: 'to', ...from })
    drawn.push({ go: 'line', ...pen })
    at = to
    left -= length
  }
  // The dashes of a line start where the line does, also off the plot.
  const [start, end] = path
  if (path.length === 2 && start.go === 'to' && end.go === 'line' && at) {
    return { path: [start, { go: 'line', ...pen }], pen }
  }
  return { path: drawn, pen }
}

/** The line that goes from the first point to the last one, or nearly. */
const firstLine = ({ lines, handles }: DrawingFigure): number => {
  const start = handles[0] ?? null
  const end = handles[handles.length - 1] ?? null
  if (!start) return 0
  let first = 0
  let nearest = Infinity
  lines.forEach(({ path }, index) => {
    const places = flattenPath(path).flat()
    const distance =
      apart(places[0] ?? NOWHERE, start) +
      apart(places[places.length - 1] ?? NOWHERE, end)
    if (distance < nearest) {
      first = index
      nearest = distance
    }
  })
  return first
}

const partOfTag = (tag: FigureTag, share: number): FigureTag | null => {
  if (share <= 0) return null
  if (share >= 1 || !HANDWRITTEN.has(tag.look)) return tag
  const letters = tag.lines.flat().reduce((sum, { text }) => sum + text.length, 0)
  let left = Math.ceil(letters * share)
  const lines: FigureTag['lines'] = []
  for (const texts of tag.lines) {
    if (left <= 0) break
    lines.push(
      texts.map((text) => {
        const written = { ...text, text: text.text.slice(0, Math.max(0, left)) }
        left -= text.text.length
        return written
      }),
    )
  }
  return { ...tag, lines }
}

/** Where the first letter begins, or where the last one ends. */
const penAt = (
  side: 'start' | 'end',
  tag: FigureTag,
  fonts: TagFonts,
  measure: MeasureText,
): Place => {
  const { box, texts, fontSize } = placeTag(tag, fonts, measure)
  const text = texts[side === 'start' ? 0 : texts.length - 1]
  if (!text) return { x: box.x, y: box.y + box.height / 2 }
  return {
    x: text.x + (side === 'start' ? 0 : measure(text.text, text.font)),
    y: text.baseline - fontSize * 0.36,
  }
}

/** A pen that is busy off the plot waits at the edge. */
const keepIn = ({ x, y }: Place, plot: Box): Place => ({
  x: Math.max(plot.x, Math.min(plot.x + plot.width, x)),
  y: Math.max(plot.y, Math.min(plot.y + plot.height, y)),
})

export const partOfFigure = (
  figure: DrawingFigure,
  share: number,
  plot: Box,
  fonts: TagFonts,
  measure: MeasureText = measureAnywhere,
): PartDrawn => {
  const { lines, tags } = figure
  const names = tags.filter(({ look }) => look === 'name')
  const others = tags.filter(({ look }) => look !== 'name')
  const hasLines = lines.length > 0
  const linesStart = names.length === 0 ? 0 : hasLines ? NAME_END : 1
  const linesEnd = !hasLines ? linesStart : others.length > 0 ? LINES_END : 1
  const firstEnd =
    lines.length > 1
      ? linesStart + (linesEnd - linesStart) * FIRST_LINE
      : linesEnd
  const first = firstLine(figure)

  const firstWords = names.at(0) ?? others.at(0)
  let pen: Place | null = firstWords
    ? penAt('start', firstWords, fonts, measure)
    : null
  const written = new Map<FigureTag, FigureTag>()
  const write = (those: Array<FigureTag>, from: number, to: number) =>
    those.forEach((tag, index) => {
      const each = (to - from) / those.length
      const start = from + each * index
      const part = partOfTag(tag, between(share, start, start + each))
      if (!part) return
      written.set(tag, part)
      pen = penAt('end', part, fonts, measure)
    })
  write(names, 0, linesStart)

  let longest = 0
  const drawn: Array<FigureLine> = []
  lines.forEach((line, index) => {
    const isFirst = index === first
    const done = isFirst
      ? between(share, linesStart, firstEnd)
      : between(share, firstEnd, linesEnd)
    const part = partOfPath(line.path, done, plot)
    // One pen, and the others go as fast as the longest that is left.
    const isNow = isFirst
      ? share <= firstEnd && (share > linesStart || names.length === 0)
      : share > firstEnd
    if (isNow && part.pen) {
      const length = lengthOf(piecesOf(line.path, plot))
      if (length >= longest) {
        pen = part.pen
        longest = length
      }
    }
    if (done > 0) drawn.push({ ...line, path: part.path })
  })
  write(others, linesEnd, 1)

  const shade = between(share, (linesStart + linesEnd) / 2, linesEnd)
  const areLinesDone = share >= linesEnd
  return {
    pen: pen && keepIn(pen, plot),
    figure: {
      ...figure,
      lines: drawn,
      fills:
        shade === 0
          ? []
          : figure.fills.map((fill) => ({
              ...fill,
              opacity: fill.opacity * shade,
            })),
      dots: figure.dots.filter(
        (_, index) =>
          between(share, linesStart, linesEnd) >=
          (index + 1) / figure.dots.length,
      ),
      tags: tags.flatMap((tag) => written.get(tag) ?? []),
      words: null,
      handles: [],
      prices: areLinesDone ? figure.prices : [],
      times: areLinesDone ? figure.times : [],
      reach: [],
    },
  }
}
