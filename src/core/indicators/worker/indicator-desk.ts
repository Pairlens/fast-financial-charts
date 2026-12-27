import { computeBuiltIn } from '../compute/compute-built-in'
import { BAR_FIELDS } from './protocol'
import type {
  BarsStep,
  ComputeStep,
  WorkerAnswer,
  WorkerProtocolRequest,
  WorkerProtocolResponse,
  WorkerStep,
} from './protocol'
import type { ChartBar, IndicatorValuePoint } from '../../../types'

type Values = Array<IndicatorValuePoint>

/** With more indicators than this, the oldest gets a whole answer again. */
const ANSWERS_KEPT = 64

/** Answers go out together, but none waits longer than this for the others. */
const PATIENCE_MS = 24

const samePoint = (
  a: IndicatorValuePoint,
  b: IndicatorValuePoint,
): boolean => {
  for (const key in a) {
    if (!Object.is(a[key], b[key])) return false
  }
  for (const key in b) {
    if (!(key in a)) return false
  }
  return true
}

const firstDifferent = (before: Values, now: Values): number => {
  const shared = Math.min(before.length, now.length)
  let index = 0
  while (index < shared && samePoint(before[index], now[index])) index += 1
  return index
}

/** The worker's side: a desk for every chart of the page. */
export class IndicatorDesks {
  private readonly desks = new Map<string, IndicatorDesk>()

  handle(
    request: WorkerProtocolRequest,
    send: (response: WorkerProtocolResponse) => void,
  ): void {
    const { chart } = request
    if (request.type === 'leave') {
      this.desks.delete(chart)
      return
    }

    const desk = this.desks.get(chart) ?? new IndicatorDesk()
    this.desks.set(chart, desk)
    desk.handle(request.steps, (answers) => {
      send({ type: 'result', chart, answers })
    })
  }
}

/** Keeps the bars of a chart, computes, answers with what changed. */
class IndicatorDesk {
  private readonly series = new Map<string, Array<ChartBar>>()

  private readonly answered = new Map<
    string,
    { requestId: string; values: Values }
  >()

  handle(
    steps: Array<WorkerStep>,
    send: (answers: Array<WorkerAnswer>) => void,
  ): void {
    let answers: Array<WorkerAnswer> = []
    let waitingSince = performance.now()

    for (const step of steps) {
      if (step.kind === 'bars') {
        this.takeBars(step)
      } else if (step.kind === 'forget') {
        this.series.delete(step.seriesId)
      } else {
        answers.push(this.compute(step))
        const now = performance.now()
        if (now - waitingSince > PATIENCE_MS) {
          send(answers)
          answers = []
          waitingSince = now
        }
      }
    }

    if (answers.length > 0) send(answers)
  }

  private takeBars(step: BarsStep): void {
    const bars = this.series.get(step.seriesId) ?? []
    this.series.set(step.seriesId, bars)

    bars.length = step.from
    for (let at = 0; at < step.bars.length; at += BAR_FIELDS.length) {
      bars.push({
        ts: step.bars[at],
        open: step.bars[at + 1],
        high: step.bars[at + 2],
        low: step.bars[at + 3],
        close: step.bars[at + 4],
        volume: step.bars[at + 5],
      })
    }
  }

  private compute(step: ComputeStep): WorkerAnswer {
    const { requestId, indicatorId } = step
    const { values, error } = computeBuiltIn(
      step.type,
      this.series.get(step.seriesId) ?? [],
      step.params,
      step.timeframeMs,
    )
    if (error !== undefined) return { requestId, from: 0, values, error }

    const before = this.answered.get(indicatorId)
    this.answered.delete(indicatorId)
    this.answered.set(indicatorId, { requestId, values })
    for (const oldest of this.answered.keys()) {
      if (this.answered.size <= ANSWERS_KEPT) break
      this.answered.delete(oldest)
    }

    const from =
      before && before.requestId === step.since
        ? firstDifferent(before.values, values)
        : 0
    return { requestId, from, values: from > 0 ? values.slice(from) : values }
  }
}
