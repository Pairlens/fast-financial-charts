import { describe, expect, test } from 'bun:test'

import { ChartStore } from '../core/engine/chart-store'
import { makeBars } from './fixtures'

describe('chart store snapshots', () => {
  test('returns lightweight snapshot by default', () => {
    const store = new ChartStore({
      props: {
        series: [{ id: 'BTC-USD', bars: makeBars(20) }],
        timeframe: '1m',
        compareMode: 'indexed',
        indicators: [
          { type: 'EMA', seriesId: 'BTC-USD', params: { period: 20 } },
        ],
        drawings: [],
        activeTool: null,
        defaultViewport: { type: 'last-bars', bars: 20 },
        viewport: undefined,
        theme: undefined,
        performance: undefined,
        interaction: undefined,
        plugins: undefined,
      },
    })

    const lite = store.getSnapshot()
    if ('series' in lite) {
      throw new Error('the lite snapshot carries the bars')
    }
    expect(lite.seriesCount).toBe(1)
  })

  test('returns full snapshot when series and indicator values requested', () => {
    const store = new ChartStore({
      props: {
        series: [{ id: 'BTC-USD', bars: makeBars(20) }],
        timeframe: '1m',
        compareMode: 'indexed',
        indicators: [
          {
            id: 'ema_1',
            type: 'EMA',
            seriesId: 'BTC-USD',
            params: { period: 20 },
          },
        ],
        drawings: [],
        activeTool: null,
        defaultViewport: { type: 'last-bars', bars: 20 },
        viewport: undefined,
        theme: undefined,
        performance: undefined,
        interaction: undefined,
        plugins: undefined,
      },
    })

    store.addIndicatorComputations([
      {
        indicator: {
          id: 'ema_1',
          type: 'EMA',
          seriesId: 'BTC-USD',
          params: { period: 20 },
          pane: 'overlay',
          color: '#4aa8ff',
          visible: true,
        },
        values: [{ ts: makeBars(1)[0].ts, value: 10 }],
        computedAt: Date.now(),
      },
    ])

    const full = store.getSnapshot({
      includeSeries: true,
      includeIndicatorValues: true,
    })

    expect('series' in full).toBe(true)
    if ('series' in full) {
      expect(full.series).toHaveLength(1)
      expect(full.indicatorResults).toHaveLength(1)
      // The engine always returned this; the type used to leave it out, so a
      // consumer asking for values had to guard with `'priceScaleMode' in`.
      expect(full.priceScaleMode).toBe(store.getSnapshotLite().priceScaleMode)
    }
  })

  test('says whether ticks changed the last bar or added one', () => {
    const bars = makeBars(30)
    const store = new ChartStore({
      props: {
        series: [{ id: 'primary', bars }],
        timeframe: '1m',
        compareMode: 'indexed',
        indicators: [],
        drawings: [],
        activeTool: null,
        defaultViewport: undefined,
        viewport: undefined,
        theme: undefined,
        performance: undefined,
        interaction: undefined,
        plugins: undefined,
      },
    })
    const told: Array<[string, boolean]> = []
    store.subscribe({
      onStateChange: (reason, onlyLastBars) => {
        told.push([reason, onlyLastBars])
      },
    })
    const { ts } = bars[29]
    const tick = (after: number, price: number) => ({
      seriesId: 'primary',
      ts: ts + after,
      price,
    })

    store.applyTick(tick(1_000, 130))
    store.applyTicks([tick(2_000, 131), tick(3_000, 129)])
    store.applyTick(tick(61_000, 132))
    store.applyTicks([tick(62_000, 133), tick(122_000, 134)])

    expect(told.filter(([reason]) => reason === 'data')).toEqual([
      ['data', true],
      ['data', true],
      ['data', false],
      ['data', false],
    ])
  })
})
