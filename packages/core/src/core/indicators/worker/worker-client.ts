import { BarsSent } from './bars-sent'
import { takeWorkerSeat } from './page-worker'
import type { WorkerSeat } from './page-worker'
import type { WorkerAnswer, WorkerStep } from './protocol'
import type {
  ChartBar,
  IndicatorValuePoint,
  IndicatorWorkerLike,
  IndicatorWorkerRequest,
  IndicatorWorkerResponse,
  PerformanceConfig,
} from '../../../types'

/**
 * Computes on the page, for where there is no worker. All the formulas come
 * with it, so a page only loads them when it has to.
 */
class InlineIndicatorWorkerClient implements IndicatorWorkerLike {
  async compute({
    requestId,
    indicator,
    bars,
    timeframeMs,
  }: IndicatorWorkerRequest): Promise<IndicatorWorkerResponse> {
    const { computeBuiltIn } = await import('../compute/compute-built-in')
    return {
      requestId,
      indicatorId: indicator.id,
      ...computeBuiltIn(indicator.type, bars, indicator.params, timeframeMs),
    }
  }

  dispose(): void {}
}

/** Series the worker keeps the bars of. A chart rarely has more than two. */
const SERIES_KEPT = 8

/** Answers the chart keeps to put the next ones together from. */
const ANSWERS_KEPT = 64

type Answer = { requestId: string; values: Array<IndicatorValuePoint> }

type Pending = {
  indicatorId: string
  /** What the worker was told the chart still has. */
  known: Answer | undefined
  resolve: (response: IndicatorWorkerResponse) => void
  reject: (error: Error) => void
}

/** Puts something at the end of a map, so that the oldest is the first. */
const renew = <Value>(
  map: Map<string, Value>,
  key: string,
  value: Value,
): void => {
  map.delete(key)
  map.set(key, value)
}

/**
 * The chart's side of the worker. What is asked in one go is sent in one go,
 * and only what the worker does not know yet; see `protocol.ts`.
 */
class BrowserIndicatorWorkerClient implements IndicatorWorkerLike {
  /** Null once there is no worker any more: then the page computes itself. */
  private seat: WorkerSeat | null

  private readonly inlineFallback = new InlineIndicatorWorkerClient()

  private readonly pending = new Map<string, Pending>()

  /** Asked for, and not sent yet. */
  private asked: Array<IndicatorWorkerRequest> = []

  /** Both have the one used last at the end. */
  private readonly sent = new Map<string, BarsSent>()
  private readonly answers = new Map<string, Answer>()

  constructor(make?: () => Worker) {
    const onAnswers = (answers: Array<WorkerAnswer>) => {
      for (const answer of answers) this.take(answer)
    }
    const onLost = (error: Error) => {
      this.seat = null
      for (const [requestId, request] of this.pending) {
        this.pending.delete(requestId)
        request.reject(error)
      }
    }
    this.seat = takeWorkerSeat({ onAnswers, onLost }, make)
  }

  private take(answer: WorkerAnswer): void {
    const { requestId, from, error } = answer
    const request = this.pending.get(requestId)
    if (!request) return
    this.pending.delete(requestId)

    const { indicatorId, known } = request
    if (error !== undefined) {
      request.resolve({ requestId, indicatorId, values: [], error })
      return
    }

    // A new array each time: that is how the chart sees that it changed.
    const values =
      from > 0 && known
        ? known.values.slice(0, from).concat(answer.values)
        : answer.values
    renew(this.answers, indicatorId, { requestId, values })
    for (const oldest of this.answers.keys()) {
      if (this.answers.size <= ANSWERS_KEPT) break
      this.answers.delete(oldest)
    }
    request.resolve({ requestId, indicatorId, values })
  }

  private send(): void {
    const requests = this.asked
    this.asked = []
    if (!this.seat) return

    const steps: Array<WorkerStep> = []
    const handedOver: Array<ArrayBuffer> = []
    const upToDate = new Map<string, Array<ChartBar>>()

    for (const { requestId, indicator, bars, timeframeMs } of requests) {
      const { seriesId } = indicator
      if (upToDate.get(seriesId) !== bars) {
        const sent = this.sent.get(seriesId) ?? new BarsSent()
        const step = sent.update(seriesId, bars)
        if (step) {
          steps.push(step)
          handedOver.push(step.bars.buffer as ArrayBuffer)
        }
        renew(this.sent, seriesId, sent)
        upToDate.set(seriesId, bars)
      }

      steps.push({
        kind: 'compute',
        requestId,
        indicatorId: indicator.id,
        type: indicator.type,
        params: indicator.params,
        timeframeMs,
        seriesId,
        since: this.pending.get(requestId)?.known?.requestId ?? null,
      })
    }

    for (const oldest of this.sent.keys()) {
      if (this.sent.size <= SERIES_KEPT) break
      this.sent.delete(oldest)
      steps.push({ kind: 'forget', seriesId: oldest })
    }

    try {
      this.seat.post(steps, handedOver)
    } catch (error) {
      // Settings that cannot be sent. The worker got nothing of this, so it is
      // told everything again next time.
      this.sent.clear()
      for (const { requestId } of requests) {
        this.pending.get(requestId)?.reject(error as Error)
        this.pending.delete(requestId)
      }
    }
  }

  async compute(
    request: IndicatorWorkerRequest,
  ): Promise<IndicatorWorkerResponse> {
    if (!this.seat) return this.inlineFallback.compute(request)

    try {
      return await new Promise<IndicatorWorkerResponse>((resolve, reject) => {
        const indicatorId = request.indicator.id
        this.pending.set(request.requestId, {
          indicatorId,
          known: this.answers.get(indicatorId),
          resolve,
          reject,
        })
        this.asked.push(request)
        if (this.asked.length === 1) queueMicrotask(() => this.send())
      })
    } catch {
      return this.inlineFallback.compute(request)
    }
  }

  dispose(): void {
    this.seat?.leave()
    this.seat = null
    this.pending.clear()
    this.sent.clear()
    this.answers.clear()
  }
}

export const createIndicatorWorkerClient = (
  wanted: PerformanceConfig['indicatorWorker'],
): IndicatorWorkerLike => {
  if (!wanted || typeof Worker === 'undefined') {
    return new InlineIndicatorWorkerClient()
  }

  try {
    return new BrowserIndicatorWorkerClient(
      typeof wanted === 'function' ? wanted : undefined,
    )
  } catch (error) {
    // The module URL cannot always be resolved: some bundlers rewrite worker
    // URLs in ways that throw here. Inline compute keeps the chart correct.
    console.warn(
      '[charts] Indicator worker could not be created, falling back to inline compute (see performance.indicatorWorker):',
      error instanceof Error ? error.message : error,
    )
    return new InlineIndicatorWorkerClient()
  }
}
