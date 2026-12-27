import { utcDay } from '../compute/pivot-points'
import { viewportSpan } from '../../data/viewport-slicer'
import { forEachOnScreen } from './on-screen'
import type { IndicatorPresenter, IndicatorValuePoint } from '../../../types'

const LEVELS = [
  { key: 'r3', color: '#ef444488', label: 'R3' },
  { key: 'r2', color: '#ef444466', label: 'R2' },
  { key: 'r1', color: '#ef444444', label: 'R1' },
  { key: 'pp', color: '#8b7dff88', label: 'PP' },
  { key: 's1', color: '#22c55e44', label: 'S1' },
  { key: 's2', color: '#22c55e66', label: 'S2' },
  { key: 's3', color: '#22c55e88', label: 'S3' },
]

/** A day narrower than this has no room for the names of its levels. */
const NAMED_FROM_WIDTH = 48

type Session = {
  day: number
  levels: IndicatorValuePoint
  from: number
  to: number
  bars: number
  lastBar: number
}

export const pivotPointsPresenter: IndicatorPresenter = (context) => {
  const { ctx, bars, width, height, viewport, theme, priceToY } = context
  const halfBar = width / viewportSpan(viewport) / 2

  const sessions: Array<Session> = []
  forEachOnScreen(context, (point, x, index) => {
    const day = utcDay(point.ts)
    const current = sessions[sessions.length - 1] as Session | undefined
    if (current?.day === day) {
      current.to = x + halfBar
      current.bars += 1
      current.lastBar = index
      return
    }
    sessions.push({
      day,
      levels: point,
      from: x - halfBar,
      to: x + halfBar,
      bars: 1,
      lastBar: index,
    })
  })

  const newest = sessions[sessions.length - 1] as Session | undefined
  if (!newest) return

  // Seven new levels at every bar of a daily chart would be a cloud of dashes.
  // There, the ones of the last bar on screen go all the way across.
  const drawn = sessions.every(({ bars: count }) => count === 1)
    ? [{ ...newest, from: 0, to: width }]
    : sessions

  // The day is not over yet, and its levels are for what is still to come.
  if (newest.lastBar === bars.length - 1) drawn[drawn.length - 1].to = width

  ctx.save()
  ctx.font = `9px ${theme.fontFamilyMono}`
  ctx.textAlign = 'left'
  ctx.lineWidth = 1

  for (const { levels, from, to } of drawn) {
    const left = Math.max(0, from)
    const right = Math.min(width, to)
    const named = right - left >= NAMED_FROM_WIDTH

    for (const { key, color, label } of LEVELS) {
      const value = Number(levels[key])
      if (!Number.isFinite(value)) continue

      const y = priceToY(value)
      if (y < 0 || y > height) continue

      ctx.strokeStyle = color
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(right, y)
      ctx.stroke()

      if (!named) continue
      ctx.fillStyle = color
      ctx.fillText(label, left + 4, y - 3)
    }
  }

  ctx.restore()
}
