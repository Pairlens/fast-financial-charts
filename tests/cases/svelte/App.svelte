<script lang="ts">
  import {
    DepthChart,
    FastFinancialChart,
  } from '@pairlens/fast-financial-charts-svelte'
  import type { Chart, ChartViewport } from '@pairlens/fast-financial-charts'
  import {
    barAt,
    depthAt,
    firstBars,
    firstDrawings,
    firstIndicators,
  } from '../shared'
  import Tool from './Tool.svelte'

  const log: Array<string> = []

  let chart = $state<Chart | null>(null)
  // Deep state on purpose, down to every bar.
  let bars = $state(firstBars())
  let drawings = $state(firstDrawings())
  let indicators = $state(firstIndicators())
  let viewport = $state<ChartViewport>()
  let round = $state(0)
  let isShown = $state(true)
  let price = $state(100)

  $effect(() => {
    log.push(chart ? 'effect with a chart' : 'effect without a chart')
    window.page = {
      chart: () => chart,
      log,
      addBar: () => bars.push(barAt(bars.length)),
      paint: (color) => {
        drawings[0].color = color
      },
      drawings: () => $state.snapshot(drawings),
      viewport: () => $state.snapshot(viewport),
      look: (next) => {
        viewport = next
      },
      again: () => {
        round += 1
      },
      show: (is) => {
        isShown = is
      },
      moveBook: (next) => {
        price = next
      },
    }
  })
</script>

<h1>Round {round}</h1>
{#if isShown}
  <FastFinancialChart
    style="height: 400px"
    series={[{ id: 'A', bars }]}
    timeframe="1h"
    theme={{ background: '#101010' }}
    bind:chart
    bind:drawings
    bind:indicators
    bind:viewport
    onReady={() => {
      log.push('ready')
      return () => log.push('gone')
    }}
  >
    <Tool />
  </FastFinancialChart>
{/if}
<DepthChart style="height: 120px" data={depthAt(price)} />
