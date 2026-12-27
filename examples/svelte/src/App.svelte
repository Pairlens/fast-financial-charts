<script lang="ts">
  import { FastFinancialChart } from '@pairlens/fast-financial-charts-svelte'
  import type {
    Chart,
    ChartType,
    DrawingObject,
    DrawingToolType,
  } from '@pairlens/fast-financial-charts'
  import {
    formatPrice,
    listenToTrades,
    loadBars,
  } from '../../shared/market'
  import Averages from './Averages.svelte'
  import Menu from './Menu.svelte'

  const PAIR = 'BTC-USD'

  // Raw: thousands of bars that only ever change as a whole.
  let bars = $state.raw(loadBars())
  let chart = $state.raw<Chart | null>(null)
  let isOpen = $state(true)
  let chartType = $state<ChartType>('candles')
  let hasAverage = $state(false)
  let activeTool = $state<DrawingToolType | null>(null)
  let drawings = $state<Array<DrawingObject>>([])

  // Trades go straight to the chart: nothing on the page runs for a price.
  $effect(() => {
    if (chart) return listenToTrades(PAIR, bars.at(-1)!.close, chart.applyTick)
  })
</script>

<main>
  <div class="toolbar">
    <h1>{PAIR}</h1>
    <select aria-label="Chart type" bind:value={chartType}>
      <option value="candles">Candles</option>
      <option value="line">Line</option>
      <option value="area">Area</option>
    </select>
    <button
      aria-pressed={hasAverage}
      onclick={() => (hasAverage = !hasAverage)}
    >
      Moving average
    </button>
    <button
      aria-pressed={activeTool === 'hline'}
      onclick={() => (activeTool = 'hline')}
    >
      Draw a level
    </button>
    <button disabled={!drawings.length} onclick={() => (drawings = [])}>
      Clear
    </button>
    <button onclick={() => (isOpen = !isOpen)}>
      {isOpen ? 'Close' : 'Open'}
    </button>
    <output>{drawings.length} drawn</output>
  </div>

  {#if isOpen}
    <FastFinancialChart
      class="chart"
      series={[{ id: PAIR, bars }]}
      timeframe="1h"
      {chartType}
      indicators={hasAverage
        ? [{ type: 'EMA', seriesId: PAIR, params: { period: 20 } }]
        : []}
      interaction={{ drawingToolMode: 'single-use' }}
      bind:chart
      bind:activeTool
      bind:drawings
    >
      <Averages />

      {#snippet hud({ hoveredBar })}
        <p class="prices" data-testid="prices">
          {hoveredBar
            ? `O ${formatPrice(hoveredBar.open)}  C ${formatPrice(hoveredBar.close)}`
            : 'Move over the chart'}
        </p>
      {/snippet}

      {#snippet contextMenu(_at, close)}
        <Menu {close} />
      {/snippet}
    </FastFinancialChart>
  {/if}
</main>
