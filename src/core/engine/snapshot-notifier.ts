import type { ChartSnapshotLite } from '../../types'

/** Tells the host how the chart is now, not more often than it wants to know. */
export class SnapshotNotifier {
  /** At least this long from one to the next. */
  throttleMs = 100

  private timer: ReturnType<typeof setTimeout> | null = null

  private lastTime = 0

  constructor(
    private readonly getSnapshot: () => ChartSnapshotLite,
    private readonly listeners: () => Array<
      ((snapshot: ChartSnapshotLite) => void) | undefined
    >,
  ) {}

  notify(): void {
    if (!this.listeners().some(Boolean)) return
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
    const snapshot = this.getSnapshot()
    for (const listener of this.listeners()) listener?.(snapshot)
  }
}
