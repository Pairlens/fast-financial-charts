export type RafSchedulerOptions = {
  maxFps: number
  onFrame: (timestamp: number) => void
}

/**
 * How early a refresh may come and still count, as a share of the time one
 * frame gets. A screen at 60 Hz comes every 16.6 ms, or every 16 or 17 where
 * the browser rounds its clock, and a cap of 60 asks for 16.7. Compared to the
 * letter, every third frame would be skipped.
 */
const EARLY = 1 / 8

/** Calls `onFrame` before the next paint, at most `maxFps` times a second. */
export class RafScheduler {
  private maxFps: number

  private readonly onFrame: (timestamp: number) => void

  private frameHandle: number | null = null

  /** When the next frame is due. */
  private dueAt = 0

  constructor(options: RafSchedulerOptions) {
    this.maxFps = Math.max(1, options.maxFps)
    this.onFrame = options.onFrame
  }

  setMaxFps(maxFps: number): void {
    this.maxFps = Math.max(1, maxFps)
  }

  requestFrame(): void {
    if (this.frameHandle !== null) {
      return
    }

    this.frameHandle = requestAnimationFrame((timestamp) => {
      this.frameHandle = null

      const budget = 1000 / this.maxFps
      const late = timestamp - this.dueAt
      if (late < -budget * EARLY) {
        this.requestFrame()
        return
      }

      // What this frame is late comes off the wait for the next one, so a cap
      // of 60 gives 60 on a screen of 144 Hz too, and not the 48 of "every
      // third refresh". After a pause there is nothing to catch up on.
      const carried = late > 0 && late < budget ? late : 0
      this.dueAt = timestamp + budget - carried
      this.onFrame(timestamp)
    })
  }

  dispose(): void {
    if (this.frameHandle !== null) {
      cancelAnimationFrame(this.frameHandle)
      this.frameHandle = null
    }
  }
}
