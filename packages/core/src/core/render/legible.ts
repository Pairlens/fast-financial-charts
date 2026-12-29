import { parseColor } from './color'
import type { Rgba } from './color'

const linear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

const luminance = ([r, g, b]: Rgba): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

const contrast = (a: number, b: number): number =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Black or white, a little of the way there. */
const mix = (color: Rgba, end: number, share: number): Rgba => [
  color[0] + (end - color[0]) * share,
  color[1] + (end - color[1]) * share,
  color[2] + (end - color[2]) * share,
  color[3],
]

const toCss = ([r, g, b, a]: Rgba): string => {
  const channels = [r, g, b].map((channel) => Math.round(channel * 255))
  return a < 1
    ? `rgba(${channels.join(', ')}, ${a})`
    : `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

const isGrey = ([r, g, b]: Rgba): boolean =>
  Math.max(r, g, b) - Math.min(r, g, b) < 0.09

/** A line is seen at this contrast, words are read at that one. */
const NEEDED = { line: 2.6, text: 4.5 } as const

/** A white line on white is no pale grey one: it becomes the ink. */
const NEEDED_OF_GREY = { line: 7, text: 9 } as const

const known = new Map<string, string>()

/**
 * The same colour where it can be seen: a yellow line on a white chart is
 * drawn a little darker. One that can be seen stays as it is.
 */
export const legible = (
  color: string,
  ground: string,
  use: 'line' | 'text',
): string => {
  const key = `${use}|${color}|${ground}`
  const before = known.get(key)
  if (before !== undefined) return before

  const rgba = parseColor(color)
  const under = luminance(parseColor(ground))
  let answer = color
  if (contrast(luminance(rgba), under) < NEEDED[use]) {
    const needed = (isGrey(rgba) ? NEEDED_OF_GREY : NEEDED)[use]
    const end = under > 0.18 ? 0 : 1
    let share = 0
    let next = rgba
    while (share < 1 && contrast(luminance(next), under) < needed) {
      share += 0.04
      next = mix(rgba, end, Math.min(1, share))
    }
    answer = toCss(next)
  }
  // Somebody drags through a colour picker all day.
  if (known.size > 500) known.clear()
  known.set(key, answer)
  return answer
}

/** What is written on a filled colour. */
export const inkOn = (color: string): string =>
  luminance(parseColor(color)) > 0.22 ? '#14110d' : '#ffffff'
