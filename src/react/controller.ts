import type { ChartEngine } from '../index'
import type { ChartCapabilities, FastFinancialChartRef } from '../types'

const NOT_THERE = 'Chart engine not initialized'

/** What a chart can do that is not on the page any more. */
const NOTHING: ChartCapabilities = {
  chartTypes: [],
  compareModes: [],
  priceScaleModes: [],
  drawingTools: [],
  indicatorTypes: [],
  mcpTools: [],
}

/**
 * What the host holds on to: every method of the engine it may call. The engine
 * is asked for each time, because it comes after the first render and goes with
 * the component. Without one a call does nothing and answers "nothing there".
 */
export const createController = (
  engine: () => ChartEngine | null,
): FastFinancialChartRef => ({
  applyTick: (update) => engine()?.applyTick(update),
  applyTicks: (updates) => engine()?.applyTicks(updates),
  appendBar: (update) => engine()?.appendBar(update),
  setSeries: (update) => engine()?.setSeries(update),
  executeCommand: (command) =>
    engine()?.executeCommand(command) ?? { ok: false, error: NOT_THERE },
  getSnapshot: (options) => {
    const current = engine()
    if (!current) throw new Error(NOT_THERE)
    return current.getSnapshot(options)
  },
  getMcpSchema: () => engine()?.getMcpSchema() ?? [],
  subscribe: (listener) => engine()?.subscribe(listener) ?? (() => undefined),
  getCapabilities: () => engine()?.getCapabilities() ?? NOTHING,
  fitContent: () => engine()?.fitContent(),
  scrollToPosition: (barIndex, animated) =>
    engine()?.scrollToPosition(barIndex, animated),
  priceToCoordinate: (price) => engine()?.priceToCoordinate(price) ?? null,
  coordinateToPrice: (y) => engine()?.coordinateToPrice(y) ?? null,
  timeToCoordinate: (ts) => engine()?.timeToCoordinate(ts) ?? null,
  coordinateToTime: (x) => engine()?.coordinateToTime(x) ?? null,
  data: (seriesId) => engine()?.data(seriesId) ?? [],
  dataByIndex: (index, seriesId) =>
    engine()?.dataByIndex(index, seriesId) ?? null,
  pop: (count, seriesId) => engine()?.pop(count, seriesId) ?? 0,
  seriesOrder: () => engine()?.seriesOrder() ?? [],
  setSeriesOrder: (orderedIds) => engine()?.setSeriesOrder(orderedIds),
  redraw: () => engine()?.redraw(),
  takeScreenshot: (options) =>
    engine()?.takeScreenshot(options) ?? { dataUrl: '' },
  addPane: (input) => engine()?.addPane(input) ?? '',
  removePane: (paneId) => engine()?.removePane(paneId) ?? false,
  swapPanes: (paneId1, paneId2) =>
    engine()?.swapPanes(paneId1, paneId2) ?? false,
  getPaneLayout: () =>
    engine()?.getPaneLayout() ?? {
      panes: [],
      layout: null,
      mainHeight: 0,
      indicatorHeight: 0,
    },
  addPrimitive: (input) => engine()?.addPrimitive(input) ?? '',
  removePrimitive: (id) => engine()?.removePrimitive(id) ?? false,
  listPrimitives: () => engine()?.listPrimitives() ?? [],
  addCustomSeries: (input) => engine()?.addCustomSeries(input) ?? '',
  removeCustomSeries: (id) => engine()?.removeCustomSeries(id) ?? false,
  updateCustomSeriesData: (id, bars) =>
    engine()?.updateCustomSeriesData(id, bars) ?? false,
  listCustomSeries: () => engine()?.listCustomSeries() ?? [],
  registerIndicatorDefinition: (definition) =>
    engine()?.registerIndicatorDefinition(definition),
  unregisterIndicatorDefinition: (type) =>
    engine()?.unregisterIndicatorDefinition(type) ?? false,
})
