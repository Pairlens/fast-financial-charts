import { slotAtTime } from '../../data/time-axis'
import { angleOf, arrowTip } from '../figure'
import { boxOf, boxPath, lineThrough, outline } from '../path'
import { moveOf } from './lines'
import type { FigureColor, FigureText, Pen, Spot } from '../figure'
import type { ChartBar, DrawingPoint } from '../../../types'

/** A plan is at least this wide, so that its handles are apart. */
const LEAST_WIDTH = 60

export const drawForecast = (pen: Pen, a: Spot, b: Spot): void => {
  const { writer } = pen.view
  pen.fill(outline(a, b, { x: b.x, y: a.y }), 0.1)
  pen.helper(lineThrough(a, { x: b.x, y: a.y }, b), {
    width: 1.25,
    opacity: 0.6,
  })
  pen.segment(a, b)
  pen.line(arrowTip(b, angleOf(a, b), 6 + pen.width * 3), {
    dash: 'solid',
    isGrip: false,
  })
  pen.dot(a, 4)
  const isRight = b.x >= a.x
  pen.tag(
    { x: b.x + (isRight ? -14 : 14), y: b.y - 6 },
    [
      moveOf(pen, a, b),
      [{ text: writer.words.by(writer.time(b.ts)), tone: 'word' }],
    ],
    { look: 'card', align: isRight ? 'right' : 'left' },
  )
  pen.figure.prices.push({ price: b.price })
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawAnchoredVwap = (pen: Pen, point: DrawingPoint): void => {
  const { bars, height, toX, toY, width, writer } = pen.view
  if (bars.length === 0) return
  const first = Math.min(
    bars.length - 1,
    Math.max(0, Math.floor(slotAtTime(bars, point.ts))),
  )
  let sum = 0
  let volume = 0
  let price = 0
  const spots: Array<{ x: number; y: number }> = []
  for (let i = first; i < bars.length; i += 1) {
    const { ts, high, low, close, volume: traded = 1 } = bars[i]
    const typical = (high + low + close) / 3
    sum += typical * traded
    volume += traded
    price = volume > 0 ? sum / volume : typical
    spots.push({ x: toX(ts), y: toY(price) })
  }
  const start = spots[0]
  const last = spots[spots.length - 1]
  pen.line(lineThrough(...spots))
  if (last.x < width) {
    pen.helper(lineThrough(last, { x: width, y: last.y }), {
      opacity: 0.6,
      isLifted: true,
    })
  }
  pen.dot(start, 4)
  const isLow = start.y + 32 > height
  pen.tag(
    { x: start.x, y: start.y + (isLow ? -20 : 20) },
    writer.words.vwapSince(writer.time(bars[first].ts)),
    { look: 'name' },
  )
  pen.figure.prices.push({ price })
  pen.handle('point', start, 'time')
}

export type PlanOutcome = {
  /** The bar that reached the target, or the stop. */
  won: number | null
  lost: number | null
  /** The best price on the way there. */
  best: number
}

/** What the candles made of a plan. The stop counts first within a bar. */
export const followPlan = (
  bars: Array<ChartBar>,
  first: number,
  { entry, target, stop }: { entry: number; target: number; stop?: number },
): PlanOutcome => {
  const isLong = target >= entry
  let best = entry
  for (let i = first + 1; i < bars.length; i += 1) {
    const { high, low } = bars[i]
    if (stop !== undefined && (isLong ? low <= stop : high >= stop)) {
      return { won: null, lost: i, best }
    }
    best = isLong
      ? Math.max(best, Math.min(target, high))
      : Math.min(best, Math.max(target, low))
    if (isLong ? high >= target : low <= target) {
      return { won: i, lost: null, best }
    }
  }
  return { won: null, lost: null, best }
}

export const drawPosition = (
  pen: Pen,
  a: Spot,
  b: Spot,
  stop?: number,
): void => {
  const { bars, toX, toY, writer } = pen.view
  const { words } = writer
  const left = Math.min(a.x, b.x)
  const right = Math.max(left + LEAST_WIDTH, a.x, b.x)
  const stopY = stop === undefined ? a.y : toY(stop)
  const zone = (from: number, to: number, end = right) =>
    boxPath(boxOf({ x: left, y: from }, { x: end, y: to }))

  const openedAt = Math.min(a.ts, b.ts)
  const first = Math.max(0, Math.floor(slotAtTime(bars, openedAt)))
  const { won, lost, best } = followPlan(bars, first, {
    entry: a.price,
    target: b.price,
    stop,
  })

  pen.fill(zone(a.y, b.y), 0.13, 'up')
  if (stop !== undefined) pen.fill(zone(a.y, stopY), 0.16, 'down')
  // The part of the way it went already.
  const until = won ?? lost ?? bars.length - 1
  const end = until > first ? Math.min(right, toX(bars[until].ts)) : left
  if (end > left && Math.abs(toY(best) - a.y) > 2) {
    pen.fill(zone(a.y, toY(best), end), 0.15, 'up')
  }

  const level = (y: number, color: FigureColor): void =>
    pen.segment(
      { x: left, y },
      { x: right, y },
      { color, width: 2, dash: 'solid' },
    )
  level(b.y, 'up')
  if (stop !== undefined) level(stopY, 'down')
  level(a.y, 'ink')

  const isWide = right - left > 210
  const hasRoom = right - left > 120
  const says = (
    word: string,
    price: number,
    reached: number | null,
  ): Array<FigureText> => [
    ...(isWide ? [{ text: word, tone: 'word' as const }] : []),
    { text: writer.percent(a.price, price, false), tone: 'strong' },
    ...(reached !== null && hasRoom
      ? [
          {
            text: words.after(writer.span(openedAt, bars[reached].ts)),
            tone: 'word' as const,
          },
        ]
      : []),
  ]
  const isUp = b.y < a.y
  pen.tag(
    { x: left + 6, y: b.y + (isUp ? 6 : -6) },
    [says(words.target, b.price, won)],
    { look: 'level', rise: isUp ? 'below' : 'above', color: 'up' },
  )
  if (stop !== undefined) {
    pen.tag(
      { x: left + 6, y: stopY + (isUp ? -6 : 6) },
      [says(words.stop, stop, lost)],
      { look: 'level', rise: isUp ? 'above' : 'below', color: 'down' },
    )
    const risk = Math.abs(a.price - stop)
    if (risk > 0) {
      pen.tag(
        { x: right - 6, y: a.y },
        words.ratio(writer.number(Math.abs(b.price - a.price) / risk, 1)),
        { look: 'solid', align: 'right', color: 'ink' },
      )
    }
  }

  const { figure } = pen
  figure.prices.push(
    { price: b.price, color: 'up' },
    { price: a.price, color: 'ink' },
  )
  if (stop !== undefined) figure.prices.push({ price: stop, color: 'down' })
  figure.area = boxOf(
    { x: left, y: Math.min(a.y, b.y, stopY) },
    { x: right, y: Math.max(a.y, b.y, stopY) },
  )

  const x = (left + right) / 2
  pen.handle('target', { x, y: b.y }, 'price')
  if (stop !== undefined) pen.handle('stop', { x, y: stopY }, 'price')
  pen.handle('entry', { x: left + (right - left) * 0.3, y: a.y }, 'price')
  pen.handle('until', { x: right, y: (a.y + b.y) / 2 }, 'time')
  pen.handle('from', { x: left, y: (a.y + b.y) / 2 }, 'time')
}
