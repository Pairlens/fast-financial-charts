import { apart, lineThrough, middle, outline } from '../path'
import { hasRoomFor, levelName, shadeBetween } from './levels'
import { DEFAULT_FIB_CHANNEL_LEVELS } from '../levels'
import type { Pen, Spot } from '../figure'
import type { Place } from '../path'
import type { LineExtendMode } from '../../../types'

/** How far a point is above or below the line through two others. */
const awayFrom = (a: Place, b: Place, point: Place): number => {
  const slope = (b.y - a.y) / (b.x - a.x || 1)
  return point.y - (a.y + slope * (point.x - a.x))
}

const lower = ({ x, y }: Place, by: number): Place => ({ x, y: y + by })

/** Both sides go on alike, a little paler than what was drawn. */
const PAST = { opacity: 0.6, isLifted: true } as const

export const drawChannel = (
  pen: Pen,
  a: Spot,
  b: Spot,
  c?: Spot,
  extend: LineExtendMode = 'none',
): void => {
  if (!c) {
    pen.segment(a, b)
    pen.points([a, b])
    return
  }
  const offset = awayFrom(a, b, c)
  const a2 = lower(a, offset)
  const b2 = lower(b, offset)

  pen.fill(outline(a, b, b2, a2), 0.13)
  pen.helper(lineThrough(middle(a, a2), middle(b, b2)))
  pen.segment(a, b)
  pen.segment(a2, b2)
  if (extend === 'right' || extend === 'both') {
    pen.onward(a, b, PAST)
    pen.onward(a2, b2, PAST)
  }
  if (extend === 'left' || extend === 'both') {
    pen.onward(b, a, PAST)
    pen.onward(b2, a2, PAST)
  }
  pen.points([a, b])
  pen.handle('p2', middle(a2, b2), 'price')
  pen.reach(a, b, c)
}

export const drawFibChannel = (
  pen: Pen,
  a: Spot,
  b: Spot,
  c?: Spot,
  levels: Array<number> = DEFAULT_FIB_CHANNEL_LEVELS,
): void => {
  if (!c) {
    pen.segment(a, b)
    pen.points([a, b])
    return
  }
  const offset = awayFrom(a, b, c)
  levels.slice(1).forEach((level, index) => {
    const from = offset * levels[index]
    const to = offset * level
    pen.fill(
      outline(lower(a, from), lower(b, from), lower(b, to), lower(a, to)),
      shadeBetween(levels[index], level),
    )
  })
  const isTight = !hasRoomFor(levels.map((level) => offset * level))
  for (const level of levels) {
    const isEdge = level === 0 || level === 1
    const from = lower(a, offset * level)
    const to = lower(b, offset * level)
    pen.segment(
      from,
      to,
      isEdge ? {} : { width: 1.25, opacity: 0.8, isLifted: false },
    )
    if (isTight && ![0, 0.382, 0.618, 1].includes(level)) continue
    pen.tag({ x: to.x + 6, y: to.y }, levelName(level), { look: 'level' })
  }
  pen.points([a, b])
  pen.handle('p2', middle(lower(a, offset), lower(b, offset)), 'price')
  pen.reach(a, b, c)
}

export const drawPitchfork = (pen: Pen, a: Spot, b: Spot, c?: Spot): void => {
  const spots = c ? [a, b, c] : [a, b]
  if (!c) {
    pen.segment(a, b)
    pen.points(spots)
    return
  }
  const { width, height } = pen.view
  const center = middle(b, c)
  const length = apart(a, center) || 1
  const reach = (width + height) * 3
  const ahead = ({ x, y }: Place): Place => ({
    x: x + ((center.x - a.x) / length) * reach,
    y: y + ((center.y - a.y) / length) * reach,
  })
  const upper = middle(b, center)
  const under = middle(c, center)
  const isFlat = apart(a, center) < 0.5

  if (!isFlat) {
    pen.fill(outline(b, ahead(b), ahead(c), c), 0.1)
    pen.fill(outline(upper, ahead(upper), ahead(under), under), 0.12)
    for (const from of [upper, under]) {
      pen.segment(from, ahead(from), {
        width: 1,
        opacity: 0.55,
        isLifted: false,
        isGrip: false,
      })
    }
  }
  pen.helper(lineThrough(b, c), { isLifted: true })
  if (!isFlat) {
    pen.segment(b, ahead(b))
    pen.segment(c, ahead(c))
    pen.segment(a, ahead(a), { width: pen.width + 0.5 })
  }
  pen.points(spots)
  pen.reach(a, b, c)
}
