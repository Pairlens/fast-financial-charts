import { INDICATOR_COMPUTE_DISPATCH } from './dispatch'
import type {
  ChartBar,
  IndicatorParams,
  IndicatorType,
  IndicatorValuePoint,
} from '../../../types'

/** Runs a built-in indicator. A fault is an answer too, never a throw. */
export const computeBuiltIn = (
  type: IndicatorType,
  bars: Array<ChartBar>,
  params: IndicatorParams,
  timeframeMs: number,
): { values: Array<IndicatorValuePoint>; error?: string } => {
  const compute = INDICATOR_COMPUTE_DISPATCH[type]
  if (!compute) {
    return { values: [], error: `Unsupported indicator type: ${type}` }
  }

  try {
    return { values: compute({ bars, params, timeframeMs }) }
  } catch (error) {
    return {
      values: [],
      error:
        error instanceof Error ? error.message : 'Indicator compute failed',
    }
  }
}
