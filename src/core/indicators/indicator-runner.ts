import type {
  IndicatorComputation,
  IndicatorInstance,
  IndicatorType,
  IndicatorValuePoint,
} from '../../types'

/** Ticks share one round: the values are asked for this long after the first. */
const ROUND_MS = 90

/**
 * After this long nobody waits for an answer any more. A script of the host can
 * hang, and its indicator would stand still for good.
 */
const STUCK_MS = 10_000

/** One failed round keeps the values there are. This many in a row do not. */
const FAILURES_ALLOWED = 2

type Job = {
  indicator: IndicatorInstance
  startedAt: number
}

export type IndicatorRunnerHost = {
  indicators: () => Array<IndicatorInstance>
  /** The values of one indicator. Null without its series, rejects on a fault. */
  compute: (
    indicator: IndicatorInstance,
  ) => Promise<Array<IndicatorValuePoint> | null>
  /** The values on screen right now, to know what they were made with. */
  current: (indicatorId: string) => IndicatorComputation | undefined
  onComputed: (computations: Array<IndicatorComputation>) => void
  /** These have no values that are true any more. */
  onDropped: (indicatorIds: Array<string>) => void
}

/** Whether two instances have the same values: colour and pane do not count. */
export const computesTheSame = (
  a: IndicatorInstance,
  b: IndicatorInstance,
): boolean => {
  if (a === b) return true
  if (a.type !== b.type || a.seriesId !== b.seriesId) return false
  const keys = Object.keys(a.params)
  return (
    keys.length === Object.keys(b.params).length &&
    keys.every((key) => a.params[key] === b.params[key])
  )
}

/**
 * Decides when the indicators of a chart are computed.
 *
 * Each one runs by itself, so a slow script of the host does not hold up the
 * moving average next to it. While one runs, new data waits for its answer
 * instead of throwing it away: with a tick every few milliseconds the answer
 * would otherwise always be too late. New settings do not wait.
 */
export class IndicatorRunner {
  private timer: ReturnType<typeof setTimeout> | null = null

  private readonly jobs = new Map<string, Job>()

  private readonly failures = new Map<string, number>()

  /** Data came in while its indicator was running. */
  private readonly waiting = new Set<string>()

  private finished: Array<IndicatorComputation> = []

  constructor(private readonly host: IndicatorRunnerHost) {}

  /** For new data: shortly, together with what else comes in until then. */
  schedule(): void {
    this.timer ??= setTimeout(() => {
      this.timer = null
      this.run()
    }, ROUND_MS)
  }

  /** For something a person changed: now. */
  run(): void {
    this.clearTimer()
    const indicators = this.host.indicators()
    const ids = new Set(indicators.map((indicator) => indicator.id))
    for (const id of [...this.jobs.keys(), ...this.failures.keys()]) {
      if (!ids.has(id)) this.forget(id)
    }
    for (const indicator of indicators) {
      this.start(indicator)
    }
  }

  /** What runs with an older definition of this type no longer counts. */
  forgetType(type: IndicatorType): void {
    for (const [id, job] of this.jobs) {
      if (job.indicator.type === type) this.forget(id)
    }
  }

  dispose(): void {
    this.clearTimer()
    this.jobs.clear()
    this.waiting.clear()
    this.finished = []
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private forget(id: string): void {
    this.jobs.delete(id)
    this.failures.delete(id)
    this.waiting.delete(id)
  }

  private start(indicator: IndicatorInstance): void {
    const running = this.jobs.get(indicator.id)
    const now = Date.now()
    if (
      running &&
      computesTheSame(running.indicator, indicator) &&
      now - running.startedAt < STUCK_MS
    ) {
      this.waiting.add(indicator.id)
      return
    }

    const job: Job = { indicator, startedAt: now }
    this.jobs.set(indicator.id, job)
    this.waiting.delete(indicator.id)
    this.host.compute(indicator).then(
      (values) => this.finish(job, values ?? 'no series'),
      () => this.finish(job, 'failed'),
    )
  }

  private finish(
    job: Job,
    result: Array<IndicatorValuePoint> | 'no series' | 'failed',
  ): void {
    const { id } = job.indicator
    // Removed, or started again with other settings.
    if (this.jobs.get(id) !== job) return
    this.jobs.delete(id)

    if (result === 'failed') {
      this.fail(job.indicator)
    } else {
      this.failures.delete(id)
      if (result === 'no series') {
        this.host.onDropped([id])
      } else {
        this.publish({
          indicator: job.indicator,
          values: result,
          computedAt: Date.now(),
        })
      }
    }

    if (this.waiting.delete(id)) this.schedule()
  }

  private fail(indicator: IndicatorInstance): void {
    const shown = this.host.current(indicator.id)
    if (!shown) return

    const failures = (this.failures.get(indicator.id) ?? 0) + 1
    this.failures.set(indicator.id, failures)
    if (
      failures > FAILURES_ALLOWED ||
      !computesTheSame(shown.indicator, indicator)
    ) {
      this.failures.delete(indicator.id)
      this.host.onDropped([indicator.id])
    }
  }

  /** Answers that arrive together are drawn together. */
  private publish(computation: IndicatorComputation): void {
    this.finished.push(computation)
    if (this.finished.length > 1) return
    queueMicrotask(() => {
      const computations = this.finished
      this.finished = []
      if (computations.length > 0) this.host.onComputed(computations)
    })
  }
}
