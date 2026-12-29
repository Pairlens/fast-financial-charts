import { textWidth } from '../render/text-width'
import type { FigureTag, FigureTagLook, FigureText } from './figure'
import type { Box } from './path'

/** The two faces of a chart: prices in one, words in the other. */
export type TagFonts = { numbers: string; words: string }

type Look = {
  size: number
  weight: number
  /** Written in the face of words, not of prices. */
  isWord: boolean
  row: number
  padding: number
  /** Above the first row and under the last. */
  margin: number
  radius: number
}

const LOOKS: Record<FigureTagLook, Look> = {
  plain: look(11.5, 500, false, 20, 6, 0, 6),
  level: look(11, 400, false, 17, 5, 0, 5),
  solid: look(11, 600, false, 18, 6, 0, 5),
  name: look(12, 600, true, 20, 6, 0, 6),
  badge: look(11.5, 700, true, 19, 5, 0, 9.5),
  'soft badge': look(11.5, 700, true, 19, 5, 0, 9.5),
  card: look(11.5, 400, false, 17, 9, 4, 9),
  words: look(14, 600, true, 19, 7, 3, 6),
  speech: look(13.5, 600, true, 18, 11, 5, 9),
}

function look(
  size: number,
  weight: number,
  isWord: boolean,
  row: number,
  padding: number,
  margin: number,
  radius: number,
): Look {
  return { size, weight, isWord, row, padding, margin, radius }
}

/** Space between two texts of a row. */
const GAP = 7

export type PlacedText = FigureText & {
  x: number
  /** Where the letters stand. */
  baseline: number
  font: string
}

export type PlacedTag = {
  tag: FigureTag
  box: Box
  radius: number
  fontSize: number
  texts: Array<PlacedText>
}

/** How wide a text is in a font. */
export type MeasureText = (text: string, font: string) => number

const fontOf = (
  { size, weight, isWord }: Look,
  tag: FigureTag,
  { tone }: FigureText,
  fonts: TagFonts,
): string => {
  const isCard = tag.look === 'card'
  if (tone === 'word') return `${isCard ? 500 : 600} 12px ${fonts.words}`
  const isStrong = tone === 'strong' || (isCard && tone && tone !== 'quiet')
  return `${isStrong ? 600 : weight} ${
    isCard && isStrong ? 13 : (tag.size ?? size)
  }px ${isWord ? fonts.words : fonts.numbers}`
}

/** Where a tag and every text in it goes. */
export const placeTag = (
  tag: FigureTag,
  fonts: TagFonts,
  measure: MeasureText,
): PlacedTag => {
  const style = LOOKS[tag.look]
  const { padding, margin, radius } = style
  const grown = tag.size === undefined ? 1 : tag.size / style.size
  const row = style.row * grown

  const rows = tag.lines.map((texts) => {
    let x = 0
    const placed = texts.map((text) => {
      const font = fontOf(style, tag, text, fonts)
      const at = x
      x += measure(text.text, font) + GAP
      return { ...text, font, x: at }
    })
    return { placed, width: Math.max(0, x - GAP) }
  })

  const isRound = tag.look === 'badge' || tag.look === 'soft badge'
  const inner = Math.max(0, ...rows.map(({ width }) => width))
  const width = Math.max(isRound ? row : 0, inner + padding * 2)
  const height = rows.length * row + margin * 2

  // Words start at their point, with the box a little around them.
  const nudge = tag.look === 'words' ? padding : 0
  const wanted =
    tag.align === 'left'
      ? tag.x - nudge
      : tag.x - (tag.align === 'right' ? width : width / 2)
  const left =
    tag.edge === undefined ? wanted : Math.min(wanted, tag.edge - width)
  const top =
    tag.rise === 'below'
      ? tag.y
      : tag.y - (tag.rise === 'above' ? height : height / 2)

  const fontSize = tag.size ?? style.size
  return {
    tag,
    box: { x: left, y: top, width, height },
    radius,
    fontSize,
    texts: rows.flatMap(({ placed, width: used }, index) =>
      placed.map((text) => ({
        ...text,
        x:
          left +
          (isRound ? (width - used) / 2 : padding) +
          text.x,
        baseline: top + margin + row * (index + 0.5) + fontSize * 0.36,
      })),
    ),
  }
}

let scratch: CanvasRenderingContext2D | null | undefined

/** For whoever has no canvas at hand. Without a page it is a good guess. */
export const measureAnywhere: MeasureText = (text, font) => {
  if (scratch === undefined) {
    scratch =
      typeof document === 'undefined'
        ? null
        : document.createElement('canvas').getContext('2d')
  }
  if (!scratch) {
    const size = Number(/([\d.]+)px/.exec(font)?.[1] ?? 12)
    return text.length * size * 0.6
  }
  return textWidth(scratch, text, font)
}
