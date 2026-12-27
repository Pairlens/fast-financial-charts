import type {
  IndicatorParams,
  IndicatorType,
  IndicatorValuePoint,
} from '../../../types'

/**
 * What a chart and the worker say to each other.
 *
 * Both remember what was said before, so a price that moves sends one bar and
 * gets one value back. With 20,000 bars and six indicators, sending everything
 * each time took most of a processor core.
 */

/** Of a series, the bars that are new or different. */
export type BarsStep = {
  kind: 'bars'
  seriesId: string
  /** The bars before this one are the same as last time. */
  from: number
  /** See `BAR_FIELDS`. Handed over, not copied. */
  bars: Float64Array
}

export type ComputeStep = {
  kind: 'compute'
  requestId: string
  indicatorId: string
  type: IndicatorType
  params: IndicatorParams
  timeframeMs: number
  seriesId: string
  /** The answer the chart still has: what is the same as in there stays away. */
  since: string | null
}

/** No longer needed. */
export type ForgetStep = { kind: 'forget'; seriesId: string }

export type WorkerStep = BarsStep | ComputeStep | ForgetStep

/**
 * All charts of a page share the worker. Each has its own bars and answers in
 * there, because two charts may call different bars by the same name.
 */
export type WorkerProtocolRequest =
  /** Done in order, so a compute step sees the bars of the steps before it. */
  | { type: 'compute'; chart: string; steps: Array<WorkerStep> }
  | { type: 'leave'; chart: string }

export type WorkerAnswer = {
  requestId: string
  /** The values before this one are those of the answer named in `since`. */
  from: number
  values: Array<IndicatorValuePoint>
  error?: string
}

export type WorkerProtocolResponse = {
  type: 'result'
  chart: string
  answers: Array<WorkerAnswer>
}

/** How a bar lies in a `BarsStep`. */
export const BAR_FIELDS = [
  'ts',
  'open',
  'high',
  'low',
  'close',
  'volume',
] as const
