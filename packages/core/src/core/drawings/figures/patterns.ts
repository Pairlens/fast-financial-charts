import { apart, lineThrough, middle, outline } from '../path'
import { ELLIOTT_WAVE_LABELS } from '../levels'
import type { Pen, Spot } from '../figure'
import type { Path } from '../path'

/** Whether a letter goes above its point: the line then comes from below. */
const isPeak = (spots: Array<Spot>, index: number): boolean => {
  const { y } = spots[index]
  if (index > 0) return y <= spots[index - 1].y
  return spots.length < 2 || y < spots[1].y
}

const letterPoints = (
  pen: Pen,
  spots: Array<Spot>,
  letters: Array<string>,
): void =>
  spots.forEach((spot, index) => {
    if (letters[index]) pen.badge(spot, letters[index], isPeak(spots, index))
  })

/** The shading over these points, as far as they are there yet. */
const shade = (
  pen: Pen,
  spots: Array<Spot>,
  corners: Array<number>,
  opacity: number,
): void => {
  if (corners.every((index) => index < spots.length)) {
    pen.fill(outline(...corners.map((index) => spots[index])), opacity)
  }
}

/** From one point to another: how long that leg is against the one before. */
type Ratio = [from: number, to: number, leg: [number, number, number, number]]

const drawLegs = (
  pen: Pen,
  spots: Array<Spot>,
  letters: string,
  shades: Array<Array<number>>,
  ratios: Array<Ratio>,
): void => {
  for (const corners of shades) shade(pen, spots, corners, 0.15)
  for (const [from, to, [a, b, c, d]] of ratios) {
    if (to >= spots.length) continue
    pen.helper(lineThrough(spots[from], spots[to]), {
      width: 1.25,
      opacity: 0.75,
    })
    const before = Math.abs(spots[d].price - spots[c].price)
    if (before === 0 || apart(spots[from], spots[to]) < 80) continue
    pen.tag(
      middle(spots[from], spots[to]),
      pen.view.writer.number(
        Math.abs(spots[b].price - spots[a].price) / before,
        2,
      ),
      { look: 'level', align: 'center' },
    )
  }
  pen.line(lineThrough(...spots))
  letterPoints(pen, spots, [...letters])
  pen.points(spots)
  pen.reach(...spots)
}

export const drawAbcd = (pen: Pen, spots: Array<Spot>): void =>
  drawLegs(pen, spots, 'ABCD', [], [
    [0, 2, [1, 2, 0, 1]],
    [1, 3, [2, 3, 1, 2]],
  ])

export const drawXabcd = (pen: Pen, spots: Array<Spot>): void =>
  drawLegs(
    pen,
    spots,
    'XABCD',
    [
      [0, 1, 2],
      [2, 3, 4],
    ],
    [
      [0, 2, [1, 2, 0, 1]],
      [1, 3, [2, 3, 1, 2]],
      [2, 4, [3, 4, 2, 3]],
      [0, 4, [1, 4, 0, 1]],
    ],
  )

export const drawTriangle = (pen: Pen, spots: Array<Spot>): void => {
  const path: Path =
    spots.length > 2 ? outline(...spots) : lineThrough(...spots)
  if (spots.length > 2) pen.fill(path, 0.13)
  pen.line(path)
  const middleY =
    spots.reduce((sum, { y }) => sum + y, 0) / Math.max(1, spots.length)
  spots.forEach((spot, index) =>
    pen.badge(spot, 'ABC'[index] ?? '', spot.y < middleY),
  )
  pen.points(spots)
  pen.reach(...spots)
}

/** Shoulder, neck, head, neck, shoulder, and out through the neckline. */
export const drawHeadShoulders = (pen: Pen, spots: Array<Spot>): void => {
  const left = spots[1]
  const right = spots[3]
  if (right) {
    const { width, writer } = pen.view
    const slope = (right.y - left.y) / (right.x - left.x || 1)
    const neckAt = (x: number) => ({ x, y: left.y + slope * (x - left.x) })
    shade(pen, spots, [1, 2, 3], 0.17)
    shade(pen, spots, [3, 4, 5], 0.17)
    // Back to where the first shoulder rose from it, or about there.
    const start = spots[0].x - (left.x - spots[0].x) * 1.4
    const end = Math.max(width, right.x)
    pen.helper(lineThrough(neckAt(start), neckAt(end)), {
      opacity: 0.7,
      dash: 'dashed',
      isLifted: true,
      isGrip: true,
    })
    pen.tag(
      { x: end - 6, y: neckAt(end - 40).y },
      [[{ text: writer.words.neckline, tone: 'word' }]],
      { look: 'level', align: 'right' },
    )
  }
  pen.line(lineThrough(...spots))
  letterPoints(pen, spots, ['L', '', 'H', '', 'R'])
  pen.points(spots)
  pen.reach(...spots)
}

export const drawElliottWave = (
  pen: Pen,
  spots: Array<Spot>,
  hasStart: boolean,
): void => {
  pen.line(lineThrough(...spots))
  if (hasStart) pen.dot(spots[0], 4)
  spots.forEach((spot, index) => {
    const letter = ELLIOTT_WAVE_LABELS[index - (hasStart ? 1 : 0)]
    if (!letter) return
    // Five waves with the move, then three against it.
    const look = letter >= 'A' ? 'soft badge' : 'badge'
    pen.badge(spot, letter, isPeak(spots, index), look)
  })
  pen.points(spots)
  pen.reach(...spots)
}
