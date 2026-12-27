import { ChartEngine } from './engine/chart-engine'
import { mountLayers } from './engine/mount-layers'
import type {
  Chart,
  ChartCapabilities,
  ChartOptions,
  ChartSnapshotLite,
} from '../types'

const GONE = 'The chart is gone: destroy() was called'

/** What a chart can do that is not on the page any more. */
const NOTHING: ChartCapabilities = {
  chartTypes: [],
  compareModes: [],
  priceScaleModes: [],
  drawingTools: [],
  indicatorTypes: [],
}

/**
 * Puts a chart into an element, which it fills: give that a width and a height.
 *
 * ```ts
 * const chart = createChart(document.querySelector('#chart')!, {
 *   series: [{ id: 'BTC-USD', bars }],
 *   timeframe: '1h',
 * })
 * chart.applyTick({ seriesId: 'BTC-USD', ts: Date.now(), price: 64_210 })
 * chart.setOptions({ chartType: 'line' })
 * chart.destroy()
 * ```
 */
export const createChart = (
  container: HTMLElement,
  options: ChartOptions,
): Chart => {
  const layers = mountLayers(container)
  let engine: ChartEngine | null
  try {
    engine = new ChartEngine({ elements: layers.elements, options })
  } catch (error) {
    // No WebGL2, for example. What the host shows instead goes in there.
    layers.remove()
    throw error
  }

  const { state, hud } = engine
  /** The answer once the chart is gone. */
  let last: ChartSnapshotLite | null = null

  // Prices go on coming in for a moment after a page has moved on. They find
  // nothing here, and the engine with all its bars is not held by them.
  return {
    setOptions: (patch) => engine?.setOptions(patch),
    sync: (options) => engine?.sync(options),
    destroy: () => {
      if (!engine) return
      last = engine.getSnapshot()
      engine.dispose()
      engine = null
      layers.remove()
    },

    applyTick: (update) => engine?.applyTick(update),
    applyTicks: (updates) => engine?.applyTicks(updates),
    appendBar: (update) => engine?.appendBar(update),
    setSeries: (update) => engine?.setSeries(update),
    data: (seriesId) => engine?.data(seriesId) ?? [],
    dataByIndex: (index, seriesId) =>
      engine?.dataByIndex(index, seriesId) ?? null,
    pop: (count, seriesId) => engine?.pop(count, seriesId) ?? 0,
    seriesOrder: () => engine?.seriesOrder() ?? [],
    setSeriesOrder: (orderedIds) => engine?.setSeriesOrder(orderedIds),
    setQuoteLines: (quotes) => engine?.setQuoteLines(quotes),

    state: { get: () => last ?? state.get(), subscribe: state.subscribe },
    hud: { get: hud.get, subscribe: hud.subscribe },
    getSnapshot: (which) => engine?.getSnapshot(which) ?? last!,
    subscribe: (listener) => engine?.subscribe(listener) ?? (() => undefined),
    executeCommand: (command) =>
      engine?.executeCommand(command) ?? { ok: false, error: GONE },
    getCapabilities: () => engine?.getCapabilities() ?? NOTHING,

    fitContent: () => engine?.fitContent(),
    scrollToPosition: (barIndex, animated) =>
      engine?.scrollToPosition(barIndex, animated),
    priceToCoordinate: (price) => engine?.priceToCoordinate(price) ?? null,
    coordinateToPrice: (y) => engine?.coordinateToPrice(y) ?? null,
    timeToCoordinate: (ts) => engine?.timeToCoordinate(ts) ?? null,
    coordinateToTime: (x) => engine?.coordinateToTime(x) ?? null,

    redraw: () => engine?.redraw(),
    takeScreenshot: (how) => engine?.takeScreenshot(how) ?? { dataUrl: '' },

    addPane: (input) => engine?.addPane(input) ?? '',
    removePane: (paneId) => engine?.removePane(paneId) ?? false,
    swapPanes: (paneId1, paneId2) =>
      engine?.swapPanes(paneId1, paneId2) ?? false,
    updatePane: (paneId, patch) => engine?.updatePane(paneId, patch) ?? false,
    getPaneLayout: () =>
      engine?.getPaneLayout() ?? {
        panes: [],
        layout: null,
        mainHeight: 0,
        indicatorHeight: 0,
      },

    addPrimitive: (input) => engine?.addPrimitive(input) ?? '',
    removePrimitive: (id) => engine?.removePrimitive(id) ?? false,
    listPrimitives: () => engine?.listPrimitives() ?? [],
    addCustomSeries: (input) => engine?.addCustomSeries(input) ?? '',
    removeCustomSeries: (id) => engine?.removeCustomSeries(id) ?? false,
    updateCustomSeriesData: (id, bars) =>
      engine?.updateCustomSeriesData(id, bars) ?? false,
    listCustomSeries: () => engine?.listCustomSeries() ?? [],
    registerIndicatorDefinition: (definition) =>
      engine?.registerIndicatorDefinition(definition),
    unregisterIndicatorDefinition: (type) =>
      engine?.unregisterIndicatorDefinition(type) ?? false,
  }
}
