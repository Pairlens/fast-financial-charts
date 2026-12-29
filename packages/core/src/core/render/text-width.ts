/** Font and text to pixels. A chart writes the same words frame after frame. */
const known = new Map<string, number>()
const MOST = 2_000

let hearsOfFonts = false

/** A font that arrives late is wider or narrower than the one before it. */
const hearOfFonts = (): void => {
  hearsOfFonts = true
  if (typeof document === 'undefined') return
  const { fonts } = document as { fonts?: Partial<FontFaceSet> }
  fonts?.addEventListener?.('loadingdone', () => known.clear())
}

/** How wide a text is. It is measured once, and looked up after that. */
export const textWidth = (
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
): number => {
  const key = `${font}\u0000${text}`
  const before = known.get(key)
  if (before !== undefined) return before

  if (!hearsOfFonts) hearOfFonts()
  ctx.font = font
  const { width } = ctx.measureText(text)
  if (known.size >= MOST) known.clear()
  known.set(key, width)
  return width
}
