import { describe, expect, test } from 'bun:test'

import { ChartMcpExecutor } from '../core/mcp/executor'
import { createMcpToolSchemas } from '../core/mcp/schema'
import { THEME_TOKENS } from '../core/theme/tokens'
import type { ChartCommand, FastFinancialChartRef } from '../types'

const createController = () => {
  const commands: Array<ChartCommand> = []
  const appliedTicks: Array<{
    seriesId: string
    ts: number
    price: number
    volume?: number
  }> = []
  const appliedTickBatches: Array<
    Array<{ seriesId: string; ts: number; price: number; volume?: number }>
  > = []

  // Only what these tests reach: a call to anything else fails loudly.
  const controller: Partial<FastFinancialChartRef> = {
    applyTick: (update) => {
      appliedTicks.push(update)
    },
    applyTicks: (updates) => {
      appliedTickBatches.push(updates)
    },
    appendBar: () => undefined,
    setSeries: () => undefined,
    executeCommand: (command) => {
      commands.push(command)
      return {
        ok: true,
        result: command.type,
      }
    },
    getSnapshot: () => ({
      timeframe: '1m',
      compareMode: 'indexed',
      chartType: 'candles',
      priceScaleMode: 'normal',
      viewport: { startIndex: 0, endIndex: 1 },
      indicators: [],
      drawings: [],
      selectedDrawingId: null,
      activeTool: null,
      hoveredBarTs: null,
      performance: {
        maxFps: 60,
        enableHiDpi: true,
        indicatorWorker: true,
        viewportMinBars: 20,
      },
      theme: THEME_TOKENS,
      seriesCount: 1,
    }),
    getMcpSchema: () => [],
    subscribe: () => () => undefined,
    getCapabilities: () => ({
      chartTypes: ['candles', 'heikinAshi', 'line', 'area'],
      compareModes: ['indexed', 'price', 'dual-axis'],
      priceScaleModes: ['normal'],
      drawingTools: ['line'],
      indicatorTypes: ['EMA'],
      mcpTools: ['applyTick'],
    }),
  }

  return {
    controller: controller as FastFinancialChartRef,
    commands,
    appliedTicks,
    appliedTickBatches,
  }
}

describe('mcp executor', () => {
  test('validates applyTick payloads', () => {
    const { controller, appliedTicks } = createController()
    const executor = new ChartMcpExecutor()
    executor.bindController(controller)

    expect(() =>
      executor.execute('applyTick', { seriesId: 'BTC-USD', ts: 1 }),
    ).toThrow()

    executor.execute('applyTick', {
      seriesId: 'BTC-USD',
      ts: 1,
      price: 100,
      volume: 2,
    })

    expect(appliedTicks).toHaveLength(1)
    expect(appliedTicks[0].seriesId).toBe('BTC-USD')
  })

  test('routes applyTicks directly to batch API', () => {
    const { controller, appliedTickBatches } = createController()
    const executor = new ChartMcpExecutor()
    executor.bindController(controller)

    executor.execute('applyTicks', {
      updates: [
        { seriesId: 'BTC-USD', ts: 1, price: 100 },
        { seriesId: 'BTC-USD', ts: 2, price: 101 },
      ],
    })

    expect(appliedTickBatches).toHaveLength(1)
    expect(appliedTickBatches[0]).toHaveLength(2)
  })

  test('rejects invalid event names for subscribeEvents', () => {
    const { controller } = createController()
    const executor = new ChartMcpExecutor()
    executor.bindController(controller)

    expect(() =>
      executor.execute('subscribeEvents', { events: ['invalid.event'] }),
    ).toThrow()
  })

  test('runs every tool that the schema offers', () => {
    const { controller } = createController()
    const executor = new ChartMcpExecutor()
    executor.bindController(controller)

    // Whatever any of them requires, and nothing one of them would refuse.
    const params = {
      seriesId: 'BTC-USD',
      ts: 1,
      price: 100,
      x: 1,
      y: 1,
      index: 0,
      barIndex: 0,
      count: 1,
      startIndex: 0,
      endIndex: 1,
      id: 'one',
      type: 'custom:one',
      paneId1: 'one',
      paneId2: 'two',
      bar: {},
      bars: [{ ts: 1 }],
      series: [],
      updates: [],
      patch: {},
      theme: {},
      events: ['drawingsChange'],
      orderedIds: ['BTC-USD'],
      compareMode: 'price',
      chartType: 'candles',
      mode: 'normal',
    }
    for (const { name } of createMcpToolSchemas()) {
      // The one place where "bars" is how many of them.
      const bars = name === 'scrollToLatest' ? 1 : params.bars
      expect(
        () => executor.execute(name, { ...params, bars }),
        name,
      ).not.toThrow()
    }
  })

  test('asks for what a pane, a primitive and a custom series need', () => {
    const { controller, commands } = createController()
    const executor = new ChartMcpExecutor()
    executor.bindController(controller)

    for (const name of [
      'removePane',
      'updatePane',
      'swapPanes',
      'addPrimitive',
      'removePrimitive',
      'addCustomSeries',
      'removeCustomSeries',
      'updateCustomSeriesData',
    ])
      expect(() => executor.execute(name, {}), name).toThrow('is required')
    expect(commands).toHaveLength(0)

    executor.execute('updatePane', { id: 'one', patch: { minHeight: 90 } })
    expect(commands).toEqual([
      { type: 'updatePane', payload: { id: 'one', patch: { minHeight: 90 } } },
    ])
  })
})
