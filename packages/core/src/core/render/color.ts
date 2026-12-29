/** Red, green, blue and opacity, each from 0 to 1. */
export type Rgba = [number, number, number, number]

const parsed = new Map<string, Rgba>()

/** Every notation of a hex colour: #rgb, #rgba, #rrggbb and #rrggbbaa. */
const parseHex = (color: string): Rgba | null => {
  const digits = /^#?([\da-f]{3,8})$/i.exec(color.trim())?.[1]
  if (!digits) return null
  const short = digits.length === 3 || digits.length === 4
  if (!short && digits.length !== 6 && digits.length !== 8) return null

  const at = (index: number): number => {
    const pair = short
      ? digits[index].repeat(2)
      : digits.slice(index * 2, index * 2 + 2)
    return Number.parseInt(pair, 16) / 255
  }
  const hasAlpha = digits.length === 4 || digits.length === 8
  return [at(0), at(1), at(2), hasAlpha ? at(3) : 1]
}

/** Whatever else CSS knows (rgb(), oklch(), a name): paint it and look. */
const paintAndRead = (color: string): Rgba | null => {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255, a / 255]
}

/** A CSS colour the way WebGL wants it. Each one is worked out once. */
export const parseColor = (color: string): Rgba => {
  let rgba = parsed.get(color)
  if (!rgba) {
    rgba =
      color === 'transparent'
        ? [0, 0, 0, 0]
        : (parseHex(color) ?? paintAndRead(color) ?? [0, 0, 0, 1])
    parsed.set(color, rgba)
  }
  return rgba
}

const faded = new Map<string, string>()

/** The same colour, seen through, whichever way it is written. */
export const fade = (color: string, opacity: number): string => {
  const key = `${color}|${opacity}`
  let answer = faded.get(key)
  if (answer === undefined) {
    const [r, g, b, a] = parseColor(color)
    const channels = [r, g, b].map((channel) => Math.round(channel * 255))
    answer = `rgba(${channels.join(', ')}, ${a * opacity})`
    if (faded.size > 500) faded.clear()
    faded.set(key, answer)
  }
  return answer
}
