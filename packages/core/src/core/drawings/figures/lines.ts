import { angleOf, arrowTip } from '../figure'
import { apart, arcPath, lineThrough } from '../path'
import { barsApart } from '../writer'
import type { FigureText, Pen, Spot } from '../figure'
import type { LineExtendMode } from '../../../types'

const DEGREES = 180 / Math.PI

/** How far a line goes on past its points is told by a paler line. */
const PAST = { opacity: 0.6, isLifted: true } as const

/** "+2.31%" in its colour and the amount beside it. */
export const moveOf = (pen: Pen, a: Spot, b: Spot): Array<FigureText> => {
  const { writer } = pen.view
  return [
    {
      text: writer.percent(a.price, b.price),
      tone: b.price >= a.price ? 'up' : 'down',
    },
    { text: writer.distance(a.price, b.price), tone: 'quiet' },
  ]
}

/** "3h 15m, 13 bars". */
export const timeOf = (pen: Pen, a: Spot, b: Spot): string => {
  const { bars, writer } = pen.view
  return `${writer.span(a.ts, b.ts)}, ${writer.words.bars(
    barsApart(bars, a.ts, b.ts),
  )}`
}

export const drawLine = (
  pen: Pen,
  a: Spot,
  b: Spot,
  extend: LineExtendMode,
): void => {
  pen.segment(a, b)
  if (extend === 'right' || extend === 'both') pen.onward(a, b, PAST)
  if (extend === 'left' || extend === 'both') pen.onward(b, a, PAST)
  // One that starts somewhere shows where.
  if (extend === 'right') pen.dot(a)
  if (extend === 'left') pen.dot(b)
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawArrow = (pen: Pen, a: Spot, b: Spot): void => {
  pen.segment(a, b)
  pen.line(arrowTip(b, angleOf(a, b), 6 + pen.width * 3), {
    dash: 'solid',
    isGrip: false,
  })
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawInfoLine = (pen: Pen, a: Spot, b: Spot): void => {
  pen.segment(a, b)
  const isRight = b.x >= a.x
  pen.tag(
    { x: b.x + (isRight ? 12 : -12), y: b.y },
    [moveOf(pen, a, b), [{ text: timeOf(pen, a, b), tone: 'word' }]],
    { look: 'card', align: isRight ? 'left' : 'right' },
  )
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawTrendAngle = (pen: Pen, a: Spot, b: Spot): void => {
  const angle = angleOf(a, b)
  const radius = Math.min(46, apart(a, b) * 0.6)
  const isRight = Math.cos(angle) >= 0
  // From the level line on the side the line goes to, the short way round.
  const level = isRight ? 0 : Math.PI
  let turn = angle - level
  if (turn > Math.PI) turn -= Math.PI * 2
  if (turn < -Math.PI) turn += Math.PI * 2

  const sweep = arcPath(a, radius, radius, level, turn)
  pen.fill([...lineThrough(a), ...sweep, { go: 'close' }], 0.16)
  pen.helper(
    lineThrough(a, { x: a.x + (isRight ? 1 : -1) * radius * 1.5, y: a.y }),
    { opacity: 0.7, isLifted: true },
  )
  pen.line(sweep, { width: 1.5, dash: 'solid', isGrip: false })
  pen.segment(a, b)

  const middle = level + turn / 2
  pen.tag(
    {
      x: a.x + Math.cos(middle) * (radius + 9),
      y: a.y + Math.sin(middle) * (radius + 9),
    },
    `${turn === 0 ? 0 : Math.round(Math.abs(turn) * DEGREES)}°`,
    { align: isRight ? 'left' : 'right' },
  )
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawHorizontalLine = (pen: Pen, price: number): void => {
  const { width, toY } = pen.view
  const y = toY(price)
  pen.segment({ x: 0, y }, { x: width, y })
  pen.name({ x: 10, y })
  pen.handle('price', { x: width / 2, y }, 'price')
  pen.figure.prices.push({ price })
}

export const drawHorizontalRay = (pen: Pen, a: Spot): void => {
  pen.segment(a, { x: Math.max(a.x, pen.view.width), y: a.y })
  pen.dot(a)
  pen.name({ x: a.x, y: a.y - 8 }, { rise: 'above' })
  pen.handle('point', a)
  pen.figure.prices.push({ price: a.price })
}

export const drawVerticalLine = (pen: Pen, ts: number): void => {
  const { height, toX } = pen.view
  const x = toX(ts)
  pen.segment({ x, y: 0 }, { x, y: height })
  pen.name({ x, y: 18 }, { align: 'center' })
  pen.handle('time', { x, y: height / 2 }, 'time')
  pen.figure.times.push(ts)
}

export const drawCrossLine = (pen: Pen, a: Spot): void => {
  const { width, height } = pen.view
  pen.segment({ x: 0, y: a.y }, { x: width, y: a.y })
  pen.segment({ x: a.x, y: 0 }, { x: a.x, y: height })
  pen.dot(a, 4)
  pen.handle('point', a)
  pen.figure.prices.push({ price: a.price })
  pen.figure.times.push(a.ts)
}
