import type {
  ChartCapabilities,
  IndicatorDefinition,
  MCPToolSchema,
} from '../../types'
import type { DrawingRegistry } from '../drawings/registry'

/** What a chart can do, for a menu or for an agent. */
export const describeCapabilities = (
  drawings: DrawingRegistry,
  indicators: { all: () => Array<IndicatorDefinition> },
  tools: Array<MCPToolSchema>,
): ChartCapabilities => ({
  chartTypes: [
    'candles',
    'heikinAshi',
    'hollowCandles',
    'line',
    'stepLine',
    'area',
    'hlcArea',
    'bar',
    'highLow',
    'baseline',
    'histogram',
    'column',
    'renko',
    'lineBreak',
    'kagi',
    'pointFigure',
  ],
  compareModes: ['indexed', 'price', 'dual-axis'],
  priceScaleModes: ['normal', 'logarithmic', 'percentage', 'indexedTo100'],
  drawingTools: [
    'select',
    ...drawings.all().map((definition) => definition.type),
  ],
  indicatorTypes: indicators.all().map((definition) => definition.type),
  mcpTools: tools.map((tool) => tool.name),
})
