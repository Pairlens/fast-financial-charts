import { computeBuiltIn } from '../compute/compute-built-in'
import { BarsSent } from './bars-sent'
import type {
  ChartBar,
  IndicatorValuePoint,
  IndicatorWorkerLike,
  IndicatorWorkerRequest,
  IndicatorWorkerResponse,
} from '../../../types'

import type {
  WorkerAnswer,
  WorkerProtocolRequest,
  WorkerProtocolResponse,
} from './protocol'

class InlineIndicatorWorkerClient implements IndicatorWorkerLike {
  async compute({
    requestId,
    indicator,
    bars,
    timeframeMs,
  }: IndicatorWorkerRequest): Promise<IndicatorWorkerResponse> {
    return {
      requestId,
      indicatorId: indicator.id,
      ...computeBuiltIn(indicator.type, bars, indicator.params, timeframeMs),
    }
  }

  dispose(): void {}
}

/**
 * How long the first worker round-trip may take before the client declares
 * the worker dead and falls back to inline compute. A healthy worker answers
 * in single-digit milliseconds; a worker whose module URL failed to load
 * never answers at all (and may not even fire onerror), which previously
 * stalled indicator computation silently and forever.
 */
const WORKER_FIRST_RESPONSE_TIMEOUT_MS = 3000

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
  private readonly worker: Worker
  private readonly inlineFallback = new InlineIndicatorWorkerClient()
  private workerDead = false
  private workerProven = false

  private readonly pending = new Map<string, Pending>()

  /** Asked for, and not sent yet. */
  private asked: Array<IndicatorWorkerRequest> = []

  /** Both have the one used last at the end. */
  private readonly sent = new Map<string, BarsSent>()
  private readonly answers = new Map<string, Answer>()

  constructor() {
    this.worker = new Worker(
      new URL('./indicator.worker.ts', import.meta.url),
      {
        type: 'module',
      },
    )

    this.worker.onmessage = (event: MessageEvent<WorkerProtocolResponse>) => {
      if (event.data?.type !== 'result') {
        return
      }

      this.workerProven = true
      for (const answer of event.data.answers) {
        this.take(answer)
      }
    }

    this.worker.onerror = (event) => {
      this.markWorkerDead(new Error(event.message || 'Indicator worker failed'))
    }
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
    if (this.workerDead) return

    const steps: WorkerProtocolRequest['steps'] = []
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
      const message: WorkerProtocolRequest = { type: 'compute', steps }
      this.worker.postMessage(message, handedOver)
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

  private markWorkerDead(error: Error): void {
    if (this.workerDead) return
    this.workerDead = true
    console.warn(
      '[charts] Indicator worker unavailable, falling back to inline compute:',
      error.message,
    )
    for (const [requestId, request] of this.pending) {
      this.pending.delete(requestId)
      request.reject(error)
    }
  }

  async compute(
    request: IndicatorWorkerRequest,
  ): Promise<IndicatorWorkerResponse> {
    if (this.workerDead) {
      return this.inlineFallback.compute(request)
    }

    const viaWorker = new Promise<IndicatorWorkerResponse>(
      (resolve, reject) => {
        const indicatorId = request.indicator.id
        this.pending.set(request.requestId, {
          indicatorId,
          known: this.answers.get(indicatorId),
          resolve,
          reject,
        })
        this.asked.push(request)
        if (this.asked.length === 1) queueMicrotask(() => this.send())
      },
    )

    // Until the worker has answered once, race it against a deadline — a
    // worker whose module failed to load never responds and never errors.
    if (this.workerProven) {
      return viaWorker.catch(() => this.inlineFallback.compute(request))
    }

    let timer: ReturnType<typeof setTimeout> | null = null
    const deadline = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(
        () => resolve('timeout'),
        WORKER_FIRST_RESPONSE_TIMEOUT_MS,
      )
    })

    try {
      const winner = await Promise.race([viaWorker, deadline])
      if (winner === 'timeout') {
        this.markWorkerDead(new Error('Indicator worker never responded'))
        return this.inlineFallback.compute(request)
      }
      return winner
    } catch {
      return this.inlineFallback.compute(request)
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  dispose(): void {
    this.workerDead = true
    this.worker.terminate()
    this.pending.clear()
    this.sent.clear()
    this.answers.clear()
    this.inlineFallback.dispose()
  }
}

export const createIndicatorWorkerClient = (
  enabled: boolean,
): IndicatorWorkerLike => {
  if (!enabled || typeof Worker === 'undefined') {
    return new InlineIndicatorWorkerClient()
  }

  try {
    return new BrowserIndicatorWorkerClient()
  } catch (error) {
    // The module URL cannot always be resolved — a CommonJS build has no
    // `import.meta.url`, and some bundlers rewrite worker URLs in ways that
    // throw at construction. Inline compute keeps the chart correct.
    console.warn(
      '[charts] Indicator worker could not be created, falling back to inline compute:',
      error instanceof Error ? error.message : error,
    )
    return new InlineIndicatorWorkerClient()
  }
}
