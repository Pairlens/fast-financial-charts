import { ChartMcpExecutor } from './executor'
import type { Chart, ChartMCP } from '../../types'

/** The tools of a chart. Without one yet, `bindChart` brings it later. */
export const createChartMcpAdapter = (chart?: Chart | null): ChartMCP => {
  const executor = new ChartMcpExecutor()
  executor.bindChart(chart ?? null)
  return executor
}
