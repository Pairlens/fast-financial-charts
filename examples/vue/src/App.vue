<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { FastFinancialChart } from '@pairlens/fast-financial-charts-vue'
import type {
  Chart,
  ChartType,
  DrawingObject,
  DrawingToolType,
} from '@pairlens/fast-financial-charts'

import { formatPrice, listenToTrades, loadBars } from '../../shared/market'
import Averages from './Averages.vue'
import Menu from './Menu.vue'

const PAIR = 'BTC-USD'

// Shallow: thousands of bars that only ever change as a whole.
const bars = shallowRef(loadBars())
const isOpen = ref(true)
const chartType = ref<ChartType>('candles')
const hasAverage = ref(false)
const activeTool = ref<DrawingToolType | null>(null)
const drawings = ref<Array<DrawingObject>>([])

// Trades go straight to the chart: nothing on the page renders for a price.
const listen = (chart: Chart, onCleanup: (stop: () => void) => void) =>
  onCleanup(listenToTrades(PAIR, bars.value.at(-1)!.close, chart.applyTick))
</script>

<template>
  <main>
    <div class="toolbar">
      <h1>{{ PAIR }}</h1>
      <select v-model="chartType" aria-label="Chart type">
        <option value="candles">Candles</option>
        <option value="line">Line</option>
        <option value="area">Area</option>
      </select>
      <button :aria-pressed="hasAverage" @click="hasAverage = !hasAverage">
        Moving average
      </button>
      <button
        :aria-pressed="activeTool === 'hline'"
        @click="activeTool = 'hline'"
      >
        Draw a level
      </button>
      <button :disabled="!drawings.length" @click="drawings = []">Clear</button>
      <button @click="isOpen = !isOpen">{{ isOpen ? 'Close' : 'Open' }}</button>
      <output>{{ drawings.length }} drawn</output>
    </div>

    <FastFinancialChart
      v-if="isOpen"
      v-model:active-tool="activeTool"
      v-model:drawings="drawings"
      class="chart"
      :series="[{ id: PAIR, bars }]"
      timeframe="1h"
      :chart-type="chartType"
      :indicators="
        hasAverage
          ? [{ type: 'EMA', seriesId: PAIR, params: { period: 20 } }]
          : []
      "
      :interaction="{ drawingToolMode: 'single-use' }"
      @ready="listen"
    >
      <Averages />

      <template #hud="{ hoveredBar }">
        <p class="prices" data-testid="prices">
          {{
            hoveredBar
              ? `O ${formatPrice(hoveredBar.open)}  C ${formatPrice(hoveredBar.close)}`
              : 'Move over the chart'
          }}
        </p>
      </template>

      <template #context-menu="{ close }">
        <Menu @close="close" />
      </template>
    </FastFinancialChart>
  </main>
</template>
