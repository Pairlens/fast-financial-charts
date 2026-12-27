import { CHART_EVENT_TYPES } from './event-log'
import { createMcpToolSchemas } from './schema'
import type {
  BarAppendUpdate,
  Chart,
  ChartCapabilities,
  ChartCommand,
  ChartEvent,
  ChartMCP,
  ChartType,
  ChartViewport,
  CustomSeriesBar,
  CustomSeriesInput,
  DrawingObject,
  IndicatorInstanceInput,
  MCPToolSchema,
  SeriesPrimitiveInput,
  SeriesReplaceUpdate,
  TickUpdate,
} from '../../types'

const assertObject = (
  input: unknown,
  toolName: string,
): Record<string, unknown> => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error(`${toolName}: params must be an object`)
  }

  return input as Record<string, unknown>
}

const asString = (
  value: unknown,
  field: string,
  toolName: string,
  options?: { required?: boolean },
): string | undefined => {
  if (value === undefined || value === null) {
    if (options?.required) {
      throw new Error(`${toolName}: ${field} is required`)
    }
    return undefined
  }

  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${toolName}: ${field} must be a non-empty string`)
  }

  return value
}

const asNumber = (
  value: unknown,
  field: string,
  toolName: string,
  options?: { required?: boolean },
): number | undefined => {
  if (value === undefined || value === null) {
    if (options?.required) {
      throw new Error(`${toolName}: ${field} is required`)
    }
    return undefined
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${toolName}: ${field} must be a finite number`)
  }

  return value
}

const asArray = <T>(
  value: unknown,
  field: string,
  toolName: string,
  validator: (entry: unknown, index: number) => T,
): Array<T> => {
  if (!Array.isArray(value)) {
    throw new Error(`${toolName}: ${field} must be an array`)
  }

  return value.map((entry, index) => validator(entry, index))
}

const asTick = (value: unknown, toolName: string): TickUpdate => {
  const payload = assertObject(value, toolName)
  return {
    seriesId: asString(payload.seriesId, 'seriesId', toolName, {
      required: true,
    })!,
    ts: asNumber(payload.ts, 'ts', toolName, { required: true })!,
    price: asNumber(payload.price, 'price', toolName, { required: true })!,
    volume: asNumber(payload.volume, 'volume', toolName),
  }
}

const asEventTypes = (
  value: unknown,
  toolName: string,
): Array<ChartEvent['type']> =>
  asArray(value, 'events', toolName, (entry) => {
    const known = CHART_EVENT_TYPES.find((type) => type === entry)
    if (!known) {
      throw new Error(`${toolName}: invalid event name ${String(entry)}`)
    }
    return known
  })

export class ChartMcpExecutor implements ChartMCP {
  private chart: Chart | null = null

  private readonly schema: Array<MCPToolSchema> = createMcpToolSchemas()

  getSchema(): Array<MCPToolSchema> {
    return this.schema.slice()
  }

  bindChart(chart: Chart | null): void {
    this.chart = chart
  }

  execute(toolName: string, params: unknown): unknown {
    if (!this.chart) {
      throw new Error('No chart is bound to the MCP tools')
    }

    const payload = assertObject(params ?? {}, toolName)

    if (toolName === 'applyTick') {
      this.chart.applyTick(asTick(payload, toolName))
      return { ok: true }
    }

    if (toolName === 'applyTicks') {
      const updates = asArray(payload.updates, 'updates', toolName, (entry) =>
        asTick(entry, toolName),
      )
      this.chart.applyTicks(updates)
      return { ok: true, count: updates.length }
    }

    if (toolName === 'appendBar') {
      const seriesId = asString(payload.seriesId, 'seriesId', toolName, {
        required: true,
      })!
      const bar = assertObject(
        payload.bar,
        toolName,
      ) as unknown as BarAppendUpdate['bar']
      this.chart.appendBar({ seriesId, bar })
      return { ok: true }
    }

    if (toolName === 'replaceSeries') {
      if (!Array.isArray(payload.series)) {
        throw new Error(`${toolName}: series must be an array`)
      }
      this.chart.setSeries(payload as unknown as SeriesReplaceUpdate)
      return { ok: true }
    }

    const result = (() => {
      switch (toolName) {
        case 'addIndicator':
          return this.chart?.executeCommand({
            type: 'addIndicator',
            payload: payload as unknown as IndicatorInstanceInput,
          })
        case 'removeIndicator':
          return this.chart?.executeCommand({
            type: 'removeIndicator',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
            },
          })
        case 'removeAllIndicators':
          return this.chart?.executeCommand({
            type: 'removeAllIndicators',
            payload: {},
          })
        case 'addDrawing':
          return this.chart?.executeCommand({
            type: 'addDrawing',
            payload: payload as unknown as Omit<DrawingObject, 'id'>,
          })
        case 'updateDrawing':
          return this.chart?.executeCommand({
            type: 'updateDrawing',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
              patch: assertObject(
                payload.patch,
                toolName,
              ) as Partial<DrawingObject>,
            },
          })
        case 'removeDrawing':
          return this.chart?.executeCommand({
            type: 'removeDrawing',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
            },
          })
        case 'clearDrawings':
          return this.chart?.executeCommand({
            type: 'clearDrawings',
            payload: {},
          })
        case 'setViewport':
          return this.chart?.executeCommand({
            type: 'setViewport',
            payload: {
              startIndex: asNumber(payload.startIndex, 'startIndex', toolName, {
                required: true,
              })!,
              endIndex: asNumber(payload.endIndex, 'endIndex', toolName, {
                required: true,
              })!,
            } as ChartViewport,
          })
        case 'scrollToLatest':
          return this.chart?.executeCommand({
            type: 'scrollToLatest',
            payload: { bars: asNumber(payload.bars, 'bars', toolName) },
          })
        case 'setCompareMode': {
          const compareMode = asString(
            payload.compareMode,
            'compareMode',
            toolName,
            { required: true },
          )
          if (
            compareMode !== 'indexed' &&
            compareMode !== 'price' &&
            compareMode !== 'dual-axis'
          ) {
            throw new Error(
              `${toolName}: compareMode must be indexed, price, or dual-axis`,
            )
          }
          return this.chart?.executeCommand({
            type: 'setCompareMode',
            payload: { compareMode },
          })
        }
        case 'setChartType': {
          const chartType = asString(payload.chartType, 'chartType', toolName, {
            required: true,
          })
          const validChartTypes: Array<ChartType> = [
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
          ]
          if (!chartType || !validChartTypes.includes(chartType as ChartType)) {
            throw new Error(
              `${toolName}: chartType must be one of ${validChartTypes.join(', ')}`,
            )
          }
          return this.chart?.executeCommand({
            type: 'setChartType',
            payload: {
              chartType: chartType as ChartType,
            },
          })
        }
        case 'getVisibleData':
          return this.chart?.executeCommand({
            type: 'getVisibleData',
            payload: { limit: asNumber(payload.limit, 'limit', toolName) },
          })
        case 'getChartState':
          return this.chart?.executeCommand({
            type: 'getChartState',
            payload: {},
          })
        case 'getIndicatorValue':
          return this.chart?.executeCommand({
            type: 'getIndicatorValue',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
              ts: asNumber(payload.ts, 'ts', toolName),
            },
          })
        case 'getDrawingState':
          return this.chart?.executeCommand({
            type: 'getDrawingState',
            payload: {},
          })
        case 'getCapabilities':
          return this.chart?.executeCommand({
            type: 'getCapabilities',
            payload: {},
          })
        case 'subscribeEvents':
          return this.chart?.executeCommand({
            type: 'subscribeEvents',
            payload: { events: asEventTypes(payload.events, toolName) },
          })
        case 'unsubscribeEvents':
          return this.chart?.executeCommand({
            type: 'unsubscribeEvents',
            payload: {
              events: asEventTypes(payload.events, toolName),
              subscriptionId: asString(
                payload.subscriptionId,
                'subscriptionId',
                toolName,
              ),
            },
          })
        case 'getEvents':
          return this.chart?.executeCommand({
            type: 'getEvents',
            payload: {
              subscriptionId: asString(
                payload.subscriptionId,
                'subscriptionId',
                toolName,
              ),
            },
          })
        case 'screenshot':
          return this.chart?.executeCommand({
            type: 'screenshot',
            payload: {},
          })
        case 'undo':
          return this.chart?.executeCommand({
            type: 'undo',
            payload: {},
          })
        case 'redo':
          return this.chart?.executeCommand({
            type: 'redo',
            payload: {},
          })
        case 'updateIndicator':
          return this.chart?.executeCommand({
            type: 'updateIndicator',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
              params: payload.params as
                Record<string, boolean | number | string> | undefined,
              color: asString(payload.color, 'color', toolName),
              visible: payload.visible as boolean | undefined,
              pane: asString(payload.pane, 'pane', toolName) as
                'overlay' | 'separate' | undefined,
            },
          })
        case 'setTheme':
          return this.chart?.executeCommand({
            type: 'setTheme',
            payload: {
              theme: assertObject(payload.theme, toolName),
            },
          })
        case 'setPriceScaleMode': {
          const mode = asString(payload.mode, 'mode', toolName, {
            required: true,
          })
          if (
            mode !== 'normal' &&
            mode !== 'logarithmic' &&
            mode !== 'percentage' &&
            mode !== 'indexedTo100'
          ) {
            throw new Error(
              `${toolName}: mode must be normal, logarithmic, percentage, or indexedTo100`,
            )
          }
          return this.chart?.executeCommand({
            type: 'setPriceScaleMode',
            payload: { mode },
          })
        }
        case 'fitContent':
          return this.chart?.executeCommand({
            type: 'fitContent',
          })
        case 'scrollToPosition':
          return this.chart?.executeCommand({
            type: 'scrollToPosition',
            payload: {
              barIndex: asNumber(payload.barIndex, 'barIndex', toolName, {
                required: true,
              })!,
              animated: payload.animated as boolean | undefined,
            },
          })
        case 'priceToCoordinate':
          return this.chart?.executeCommand({
            type: 'priceToCoordinate',
            payload: {
              price: asNumber(payload.price, 'price', toolName, {
                required: true,
              })!,
            },
          })
        case 'coordinateToPrice':
          return this.chart?.executeCommand({
            type: 'coordinateToPrice',
            payload: {
              y: asNumber(payload.y, 'y', toolName, { required: true })!,
            },
          })
        case 'timeToCoordinate':
          return this.chart?.executeCommand({
            type: 'timeToCoordinate',
            payload: {
              ts: asNumber(payload.ts, 'ts', toolName, { required: true })!,
            },
          })
        case 'coordinateToTime':
          return this.chart?.executeCommand({
            type: 'coordinateToTime',
            payload: {
              x: asNumber(payload.x, 'x', toolName, { required: true })!,
            },
          })
        case 'getData':
          return this.chart?.executeCommand({
            type: 'getData',
            payload: {
              seriesId: asString(payload.seriesId, 'seriesId', toolName),
              limit: asNumber(payload.limit, 'limit', toolName),
              offset: asNumber(payload.offset, 'offset', toolName),
            },
          })
        case 'getDataByIndex':
          return this.chart?.executeCommand({
            type: 'getDataByIndex',
            payload: {
              index: asNumber(payload.index, 'index', toolName, {
                required: true,
              })!,
              seriesId: asString(payload.seriesId, 'seriesId', toolName),
            },
          })
        case 'popBars':
          return this.chart?.executeCommand({
            type: 'popBars',
            payload: {
              count: asNumber(payload.count, 'count', toolName, {
                required: true,
              })!,
              seriesId: asString(payload.seriesId, 'seriesId', toolName),
            },
          })
        case 'getSeriesOrder':
          return this.chart?.executeCommand({
            type: 'getSeriesOrder',
          })
        case 'setSeriesOrder': {
          const orderedIds = asArray(
            payload.orderedIds,
            'orderedIds',
            toolName,
            (entry) => {
              const id = asString(entry, 'orderedIds[]', toolName, {
                required: true,
              })
              if (!id)
                throw new Error(
                  `${toolName}: orderedIds[] must be non-empty strings`,
                )
              return id
            },
          )
          return this.chart?.executeCommand({
            type: 'setSeriesOrder',
            payload: { orderedIds },
          })
        }
        case 'takeScreenshot':
          return this.chart?.executeCommand({
            type: 'takeScreenshot',
            payload: {
              includeCrosshair: payload.includeCrosshair as boolean | undefined,
              includeOverlays: payload.includeOverlays as boolean | undefined,
            },
          })
        // Panes, primitives and custom series: the engine checks what is in
        // them, so only what the schema calls required is checked here.
        case 'addPane':
          return this.chart?.executeCommand({
            type: 'addPane',
            payload: payload as Extract<
              ChartCommand,
              { type: 'addPane' }
            >['payload'],
          })
        case 'removePane':
          return this.chart?.executeCommand({
            type: 'removePane',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
            },
          })
        case 'swapPanes':
          return this.chart?.executeCommand({
            type: 'swapPanes',
            payload: {
              paneId1: asString(payload.paneId1, 'paneId1', toolName, {
                required: true,
              })!,
              paneId2: asString(payload.paneId2, 'paneId2', toolName, {
                required: true,
              })!,
            },
          })
        case 'updatePane':
          return this.chart?.executeCommand({
            type: 'updatePane',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
              patch: assertObject(payload.patch, toolName),
            },
          })
        case 'getPaneLayout':
          return this.chart?.executeCommand({
            type: 'getPaneLayout',
            payload: {},
          })
        case 'addPrimitive':
          asString(payload.seriesId, 'seriesId', toolName, { required: true })
          return this.chart?.executeCommand({
            type: 'addPrimitive',
            payload: payload as unknown as SeriesPrimitiveInput,
          })
        case 'removePrimitive':
          return this.chart?.executeCommand({
            type: 'removePrimitive',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
            },
          })
        case 'listPrimitives':
          return this.chart?.executeCommand({
            type: 'listPrimitives',
            payload: {},
          })
        case 'addCustomSeries':
          asString(payload.id, 'id', toolName, { required: true })
          asString(payload.type, 'type', toolName, { required: true })
          asArray(payload.bars, 'bars', toolName, (bar) =>
            assertObject(bar, toolName),
          )
          return this.chart?.executeCommand({
            type: 'addCustomSeries',
            payload: payload as unknown as CustomSeriesInput,
          })
        case 'removeCustomSeries':
          return this.chart?.executeCommand({
            type: 'removeCustomSeries',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
            },
          })
        case 'updateCustomSeriesData':
          return this.chart?.executeCommand({
            type: 'updateCustomSeriesData',
            payload: {
              id: asString(payload.id, 'id', toolName, { required: true })!,
              bars: asArray(payload.bars, 'bars', toolName, (bar) =>
                assertObject(bar, toolName),
              ) as unknown as Array<CustomSeriesBar>,
            },
          })
        case 'listCustomSeries':
          return this.chart?.executeCommand({
            type: 'listCustomSeries',
            payload: {},
          })
        default:
          throw new Error(`Unsupported MCP tool: ${toolName}`)
      }
    })()

    if (!result?.ok) {
      throw new Error(result?.error ?? `MCP command failed: ${toolName}`)
    }

    // The chart does not know its tools: they are only loaded for an agent.
    if (toolName === 'getCapabilities') {
      return {
        ...(result.result as ChartCapabilities),
        mcpTools: this.schema.map((tool) => tool.name),
      }
    }

    return result.result
  }
}
