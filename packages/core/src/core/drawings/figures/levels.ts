import { angleOf } from '../figure'
import { apart, arcPath, boxOf, boxPath, lineThrough } from '../path'
import {
  DEFAULT_FIB_EXTENSION_LEVELS,
  DEFAULT_FIB_LEVELS,
  DEFAULT_FIB_TIME_ZONE_LEVELS,
  DEFAULT_FIB_WEDGE_LEVELS,
  DEFAULT_GANN_BOX_LEVELS,
  GANN_FAN_LINES,
} from '../levels'
import type { FigureText, Pen, Spot } from '../figure'
import type { Path, Place } from '../path'
import type { LineExtendMode } from '../../../types'

/** Levels that keep their name when there is no room for all of them. */
const MAIN_LEVELS = [0, 0.382, 0.618, 1, 1.618, 2.618]

/** 0.618, 1, 0.25: as somebody says it. */
export const levelName = (level: number): string =>
  String(Math.round(level * 1000) / 1000)

/** The pocket between 0.5 and 0.618 is what everybody looks at. */
export const shadeBetween = (from: number, to: number): number => {
  if (from >= 0.5 && to <= 0.618) return 0.22
  if (from >= 0.382 && to <= 0.618) return 0.12
  return 0.06
}

/** Whether every line of these is far enough from the next for its name. */
export const hasRoomFor = (offsets: Array<number>, needed = 15): boolean =>
  offsets.every(
    (offset, index) =>
      index === 0 || Math.abs(offset - offsets[index - 1]) >= needed,
  )

const isPocket = (level: number): boolean => level >= 0.5 && level <= 0.618

const sorted = (levels: Array<number>): Array<number> =>
  [...levels].sort((a, b) => a - b)

const priceLevel = (pen: Pen, level: number, price: number): Array<FigureText> => [
  { text: levelName(level), tone: 'strong' },
  { text: pen.view.writer.price(price) },
]

export const drawFibonacci = (
  pen: Pen,
  a: Spot,
  b: Spot,
  {
    levels: given = DEFAULT_FIB_LEVELS,
    zeroAt = 'start',
    // The lines have always reached the candles of today, also before a
    // drawing could say how far they go.
    extend = 'right',
  }: {
    levels?: Array<number>
    zeroAt?: 'start' | 'end'
    extend?: LineExtendMode
  },
): void => {
  const levels = sorted(given)
  const { width, toY } = pen.view
  const [zero, one] = zeroAt === 'end' ? [b, a] : [a, b]
  const priceAt = (level: number): number =>
    zero.price + (one.price - zero.price) * level
  const ys = levels.map((level) => toY(priceAt(level)))

  const left = Math.min(a.x, b.x)
  const right = Math.max(a.x, b.x)
  const goesLeft = extend === 'left' || extend === 'both'
  const goesRight = extend === 'right' || extend === 'both'

  levels.slice(1).forEach((level, index) => {
    const shade = shadeBetween(levels[index], level)
    const from = ys[index]
    const to = ys[index + 1]
    pen.fill(
      boxPath(boxOf({ x: left, y: from }, { x: right, y: to })),
      shade,
    )
    if (goesLeft && left > 0) {
      pen.fill(boxPath(boxOf({ x: 0, y: from }, { x: left, y: to })), shade * 0.55)
    }
    if (goesRight && right < width) {
      pen.fill(
        boxPath(boxOf({ x: right, y: from }, { x: width, y: to })),
        shade * 0.55,
      )
    }
  })

  const isTight = !hasRoomFor(ys)
  levels.forEach((level, index) => {
    const y = ys[index]
    const isEdge = level === 0 || level === levels[levels.length - 1]
    const isMain = isPocket(level)
    pen.segment(
      { x: left, y },
      { x: right, y },
      {
        width: isEdge ? pen.width : isMain ? 1.5 : 1,
        opacity: isEdge || isMain ? 1 : 0.7,
        isLifted: isEdge,
      },
    )
    const past = {
      width: isMain ? 1.5 : 1,
      opacity: isMain ? 0.85 : 0.5,
      isLifted: false,
    }
    if (goesLeft && left > 0) pen.segment({ x: 0, y }, { x: left, y }, past)
    if (goesRight && right < width) {
      pen.segment({ x: right, y }, { x: width, y }, past)
    }
    if (isTight && !MAIN_LEVELS.includes(level)) return
    const says = [priceLevel(pen, level, priceAt(level))]
    if (goesRight) {
      pen.tag({ x: width - 6, y }, says, { look: 'level', align: 'right' })
    } else {
      pen.levelTag(left, { x: right, y }, says)
    }
  })

  pen.helper(lineThrough(a, b), { opacity: 0.9, isLifted: true, isGrip: true })
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawFibExtension = (
  pen: Pen,
  a: Spot,
  b: Spot,
  c?: Spot,
  given: Array<number> = DEFAULT_FIB_EXTENSION_LEVELS,
): void => {
  const spots = c ? [a, b, c] : [a, b]
  pen.helper(lineThrough(...spots), {
    opacity: 1,
    isLifted: true,
    isGrip: true,
  })
  pen.points(spots)
  pen.reach(...spots)
  if (!c) return

  const levels = sorted(given)
  const { width, height, toY } = pen.view
  const priceAt = (level: number): number =>
    c.price + (b.price - a.price) * level
  const ys = levels.map((level) => toY(priceAt(level)))
  const right = Math.max(width, c.x)

  levels.slice(1).forEach((level, index) => {
    const isGoal = levels[index] >= 0.5 && level <= 1
    pen.fill(
      boxPath(boxOf({ x: c.x, y: ys[index] }, { x: right, y: ys[index + 1] })),
      isGoal ? 0.18 : 0.06,
    )
  })
  const isTight = !hasRoomFor(ys)
  levels.forEach((level, index) => {
    const y = ys[index]
    const isMain = level === 0.618 || level === 1
    pen.segment(
      { x: c.x, y },
      { x: right, y },
      {
        width: isMain ? pen.width : 1.25,
        opacity: isMain ? 1 : 0.7,
        isLifted: isMain,
      },
    )
    if (isTight && !MAIN_LEVELS.includes(level)) return
    if (y < 4 || y > height - 4) return
    pen.tag({ x: right - 6, y }, [priceLevel(pen, level, priceAt(level))], {
      look: 'level',
      align: 'right',
    })
  })
}

export const drawFibTimeZones = (
  pen: Pen,
  a: Spot,
  b: Spot,
  levels: Array<number> = DEFAULT_FIB_TIME_ZONE_LEVELS,
): void => {
  const { width, height } = pen.view
  const step = b.x - a.x
  let before = a.x
  levels.forEach((level, index) => {
    const x = a.x + step * level
    if (index > 1 && index % 2 === 0) {
      pen.fill(boxPath(boxOf({ x: before, y: 0 }, { x, y: height })), 0.07)
    }
    before = x
    // Three hundred bars on, a line is far outside: the time axis ends too.
    if (x < -20 || x > width + 20) return
    const isAnchor = level === 0 || level === 1
    pen.segment(
      { x, y: 0 },
      { x, y: height },
      isAnchor ? {} : { width: 1.25, opacity: 0.8 },
    )
    pen.tag({ x, y: height - 14 }, String(level), {
      look: 'badge',
      align: 'center',
    })
  })
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawFibWedge = (
  pen: Pen,
  a: Spot,
  b: Spot,
  c?: Spot,
  given: Array<number> = DEFAULT_FIB_WEDGE_LEVELS,
): void => {
  if (!c) {
    pen.segment(a, b)
    pen.points([a, b])
    return
  }
  const radius = Math.max(apart(a, b), apart(a, c))
  const from = angleOf(a, b)
  const to = angleOf(a, c)
  let turn = to - from
  if (turn > Math.PI) turn -= Math.PI * 2
  if (turn < -Math.PI) turn += Math.PI * 2
  const at = (angle: number, distance: number): Place => ({
    x: a.x + Math.cos(angle) * distance,
    y: a.y + Math.sin(angle) * distance,
  })

  const levels = sorted(given)
  const rings = levels[0] === 0 ? levels : [0, ...levels]
  rings.slice(1).forEach((level, index) => {
    const inner = radius * rings[index]
    const outer = radius * level
    const ring: Path = [
      ...lineThrough(at(from, inner), at(from, outer)),
      ...arcPath(a, outer, outer, from, turn),
      ...(inner > 0
        ? arcPath(a, inner, inner, to, -turn)
        : lineThrough(a, a).slice(1)),
      { go: 'close' },
    ]
    pen.fill(ring, shadeBetween(rings[index], level))
  })

  const low = Math.sin(to) > Math.sin(from) ? to : from
  const isTight = !hasRoomFor(
    rings.map((level) => radius * level),
    30,
  )
  for (const level of levels) {
    if (level === 0) continue
    const isEdge = level === levels[levels.length - 1]
    pen.line(
      arcPath(a, radius * level, radius * level, from, turn),
      isEdge ? {} : { width: 1.25, opacity: 0.8, isLifted: false },
    )
    if (isTight && !MAIN_LEVELS.includes(level)) continue
    const { x, y } = at(low, radius * level)
    pen.tag({ x, y: y + 13 }, levelName(level), {
      look: 'level',
      align: 'center',
    })
  }
  pen.line(lineThrough(at(from, radius), a, at(to, radius)))
  pen.points([a, b, c])
  pen.reach(a, b, c)
}

export const drawGannFan = (pen: Pen, a: Spot, b: Spot): void => {
  const { width, height } = pen.view
  const dx = b.x - a.x
  const dy = b.y - a.y
  pen.ends(a, b)
  pen.reach(a, b)
  if (dx === 0 && dy === 0) return

  const length = ((width + height) * 3) / (Math.hypot(dx, dy) || 1)
  const end = (ratio: number): Place => ({
    x: a.x + dx * length,
    y: a.y + dy * ratio * length,
  })
  for (const [ratio, opacity] of [
    [2, 0.09],
    [3, 0.05],
  ]) {
    pen.fill(
      [...lineThrough(a, end(ratio), end(1 / ratio)), { go: 'close' }],
      opacity,
    )
  }

  for (const { ratio, label } of GANN_FAN_LINES) {
    const isMain = ratio === 1
    const isNear = ratio === 2 || ratio === 1 / 2
    pen.segment(
      a,
      end(ratio),
      isMain
        ? { width: pen.width + 0.5 }
        : { width: 1.25, opacity: isNear ? 0.85 : 0.5, isLifted: false },
    )

    // Its name is where it leaves the plot: at the side, or above and below.
    const look = isMain ? 'solid' : 'level'
    const edge = dx > 0 ? width - 6 : 6
    const y = dx === 0 ? Infinity : a.y + ((dy * ratio) / dx) * (edge - a.x)
    if (y > 12 && y < height - 10) {
      if (ratio > 0.2 || height > 400) {
        pen.tag({ x: edge, y }, label, {
          look,
          align: dx > 0 ? 'right' : 'left',
        })
      }
    } else if (ratio < 5 && dy !== 0) {
      const at = dy < 0 ? 12 : height - 12
      pen.tag({ x: a.x + (dx / (dy * ratio)) * (at - a.y), y: at }, label, {
        look,
        align: 'center',
      })
    }
  }
}

export const drawGannBox = (
  pen: Pen,
  a: Spot,
  b: Spot,
  levels: Array<number> = DEFAULT_GANN_BOX_LEVELS,
): void => {
  const box = boxOf(a, b)
  const { x, y, width, height } = box
  pen.fill(boxPath(box), 0.07)
  pen.fill(
    boxPath({ x, y: y + height * 0.382, width, height: height * 0.236 }),
    0.1,
  )
  pen.fill(
    boxPath({ x: x + width * 0.382, y, width: width * 0.236, height }),
    0.1,
  )

  const inside = { isLifted: false, isGrip: false }
  for (const level of levels) {
    const look = { ...inside, width: 1, opacity: level === 0.5 ? 0.9 : 0.5 }
    const row = y + height * level
    const column = x + width * level
    pen.segment({ x, y: row }, { x: x + width, y: row }, look)
    pen.segment({ x: column, y }, { x: column, y: y + height }, look)
  }
  const diagonal = { ...inside, width: 1.25, opacity: 0.8 }
  pen.segment(a, b, diagonal)
  pen.segment({ x: b.x, y: a.y }, { x: a.x, y: b.y }, diagonal)
  pen.line(boxPath(box))

  const isTight = !hasRoomFor(sorted(levels).map((level) => level * height), 24)
  for (const level of levels) {
    if (isTight && ![0.25, 0.5, 0.75].includes(level)) continue
    if (height < 60 && level !== 0.5) continue
    pen.levelTag(
      x,
      { x: x + width, y: y + height * level },
      levelName(level),
    )
  }
  pen.corners(a, b)
  pen.reach(a, b)
}
