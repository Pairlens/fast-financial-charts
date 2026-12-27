import { sameContent } from '../options/same-content'
import type { ChartSnapshotLite, ChartSource } from '../../types'

/**
 * What the chart shows, for whoever draws something around it. Not told more
 * often than they want to know, and not when only the prices moved.
 */
export class StateSource implements ChartSource<ChartSnapshotLite> {
  /** At least this long from one to the next. */
  throttleMs = 100

  private readonly listeners = new Set<() => void>()

  private value: ChartSnapshotLite

  private timer: ReturnType<typeof setTimeout> | null = null

  private lastTime = 0

  constructor(
    private readonly read: () => ChartSnapshotLite,
    /** The host's own callback, which hears of every frame. */
    private readonly onSnapshot: () =>
      ((snapshot: ChartSnapshotLite) => void) | undefined,
  ) {
    this.value = read()
  }

  readonly get = (): ChartSnapshotLite => {
    // With listeners it changes when they are told, and not in between.
    if (this.listeners.size === 0) this.take(this.read())
    return this.value
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    if (this.listeners.size === 0) this.take(this.read())
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** After a frame. */
  notify(): void {
    if (this.listeners.size === 0 && !this.onSnapshot()) return
    const wait = this.lastTime + this.throttleMs - performance.now()
    if (wait <= 0) this.send()
    // The last change of a burst has to arrive too.
    else this.timer ??= setTimeout(() => this.send(), wait)
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private send(): void {
    this.dispose()
    this.lastTime = performance.now()
    const snapshot = this.read()
    this.onSnapshot()?.(snapshot)
    if (this.take(snapshot)) {
      for (const listener of this.listeners) listener()
    }
  }

  /** Parts that say the same as before stay the same object. */
  private take(snapshot: ChartSnapshotLite): boolean {
    const before = this.value as Record<string, unknown>
    const next: Record<string, unknown> = { ...snapshot }
    let changed = false
    for (const key in next) {
      if (sameContent(before[key], next[key])) next[key] = before[key]
      else changed = true
    }
    if (changed) this.value = next as ChartSnapshotLite
    return changed
  }
}
