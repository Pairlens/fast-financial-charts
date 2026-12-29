import type { ChartBar, DrawingPlacing, DrawingPoint } from '../../types'
import type { Place } from '../drawings/path'
import type { ChartHost } from './chart-host'
import type { DrawingScene } from './drawing-scene'
import type { Plot } from './plot'

/** This close to a price of the bar below it, the magnet takes the pointer. */
const MAGNET_REACH = 16

const EIGHTH = Math.PI / 4

/** The keys that are held, of those that mean something. */
export type HeldKeys = { shift: boolean; alt: boolean }

export const NO_KEYS: HeldKeys = { shift: false, alt: false }

/** Where a point goes, for a place of the pointer. */
export type Aim = Place & {
  point: DrawingPoint
  caught: DrawingPlacing['caught']
  isStraight: boolean
}

type AimInput = Place & {
  keys: HeldKeys
  /** What it goes straight on from, with Shift. */
  from?: DrawingPoint | null
  /** Anywhere: a line that is drawn by hand. */
  isFree?: boolean
}

const PRICES = ['high', 'low', 'open', 'close'] as const

/** Finds the bar and the price somebody means. */
export class DrawingAim {
  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly scene: DrawingScene,
  ) {}

  at({ x, y, keys, from, isFree = false }: AimInput): Aim {
    if (isFree) return this.freely(x, y)

    const ts = this.plot.xToTime(x) ?? 0
    const middle = this.scene.toX(ts)
    if (keys.shift && from) return this.straight(ts, middle, y, from)

    const caught = keys.alt ? null : this.catch(x, y)
    if (caught) {
      const { price, name } = caught
      return {
        x: middle,
        y: this.scene.toY(price),
        point: { ts, price },
        caught: name,
        isStraight: false,
      }
    }
    return {
      x: middle,
      y,
      point: { ts, price: this.plot.projection.toPrice(y) },
      caught: null,
      isStraight: false,
    }
  }

  private freely(x: number, y: number): Aim {
    const point = this.scene.toPoint(x, y)
    return { x, y, point, caught: null, isStraight: false }
  }

  /** Level, upright, or halfway between the two as it looks on the screen. */
  private straight(ts: number, x: number, y: number, from: DrawingPoint): Aim {
    const { toX, toY } = this.scene
    const start = { x: toX(from.ts), y: toY(from.price) }
    const angle =
      Math.round(Math.atan2(y - start.y, x - start.x) / EIGHTH) * EIGHTH
    const isLevel = Math.abs(Math.sin(angle)) < 0.01
    const isUpright = Math.abs(Math.cos(angle)) < 0.01
    if (isLevel) {
      const point = { ts, price: from.price }
      return { x, y: start.y, point, caught: null, isStraight: true }
    }
    const at = isUpright
      ? { x: start.x, y }
      : { x, y: start.y + Math.tan(angle) * (x - start.x) }
    return {
      ...at,
      point: {
        ts: isUpright ? from.ts : ts,
        price: this.plot.projection.toPrice(at.y),
      },
      caught: null,
      isStraight: true,
    }
  }

  /** The nearest of the four prices of the bar at an x. */
  private catch(
    x: number,
    y: number,
  ): { price: number; name: (typeof PRICES)[number] } | null {
    if (!this.host.store.interaction.drawingSnap) return null
    // There are none yet in the time to come.
    const bar = this.plot.bars[this.plot.slotAt(x)] as ChartBar | undefined
    if (!bar) return null
    let nearest: { price: number; name: (typeof PRICES)[number] } | null = null
    let reach = MAGNET_REACH
    for (const name of PRICES) {
      const distance = Math.abs(this.scene.toY(bar[name]) - y)
      if (distance >= reach) continue
      nearest = { price: bar[name], name }
      reach = distance
    }
    return nearest
  }

  /** Whether two points are in the same place, for whoever looks at them. */
  isNear(point: DrawingPoint | undefined, { x, y }: Place, reach = 11): boolean {
    if (!point) return false
    const { toX, toY } = this.scene
    return Math.hypot(toX(point.ts) - x, toY(point.price) - y) < reach
  }
}

