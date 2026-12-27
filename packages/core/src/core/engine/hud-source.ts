import type { ChartBar, ChartHudPayload, ChartSource } from '../../types'

const NOTHING_THERE: ChartHudPayload = {
  hoveredBar: null,
  hoveredDrawing: null,
  hoveredCustomBar: null,
  hoveredCustomSeriesId: null,
}

const isSame = (a: ChartHudPayload, b: ChartHudPayload): boolean =>
  a.hoveredBar === b.hoveredBar &&
  a.hoveredDrawing === b.hoveredDrawing &&
  a.hoveredCustomBar === b.hoveredCustomBar &&
  a.hoveredCustomSeriesId === b.hoveredCustomSeriesId

/**
 * What is under the pointer. A mouse reports up to a thousand moves a second,
 * most of them over the same bar; whoever shows the prices of that bar hears
 * of another one, at most once per frame.
 */
export class HudSource implements ChartSource<ChartHudPayload> {
  private readonly listeners = new Set<() => void>()

  private value = NOTHING_THERE

  private next = NOTHING_THERE

  private frame: number | null = null

  readonly get = (): ChartHudPayload => this.value

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  move(payload: ChartHudPayload): void {
    this.next = payload
    if (this.listeners.size === 0) this.show()
    else this.frame ??= requestAnimationFrame(() => this.show())
  }

  /** The price moves the last bar, also while the pointer rests on it. */
  follow(last: ChartBar | undefined): void {
    const { hoveredBar } = this.next
    if (!last || !hoveredBar || hoveredBar === last) return
    if (hoveredBar.ts === last.ts) {
      this.move({ ...this.next, hoveredBar: last })
    }
  }

  /** Another symbol: the prices of the one before must not stay. */
  reset(): void {
    this.next = NOTHING_THERE
    this.show()
  }

  dispose(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
  }

  private show(): void {
    this.dispose()
    if (isSame(this.value, this.next)) return
    this.value = this.next
    for (const listener of this.listeners) listener()
  }
}
