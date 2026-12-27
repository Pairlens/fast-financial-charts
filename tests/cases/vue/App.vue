<script setup lang="ts">
import { onMounted, onUpdated, ref, useTemplateRef } from 'vue'
import {
  DepthChart,
  FastFinancialChart,
} from '@pairlens/fast-financial-charts-vue'
import type { Chart, ChartViewport } from '@pairlens/fast-financial-charts'

import {
  barAt,
  depthAt,
  firstBars,
  firstDrawings,
  firstIndicators,
} from '../shared'
import Tool from './Tool.vue'

const log: Array<string> = []
let renders = 1
onUpdated(() => {
  renders += 1
})

const view = useTemplateRef('view')
const second = useTemplateRef('second')
// Deep on purpose, down to every bar.
const bars = ref(firstBars())
const drawings = ref(firstDrawings())
const indicators = ref(firstIndicators())
const viewport = ref<ChartViewport>()
const round = ref(0)
const isShown = ref(true)
const activity = ref<'visible' | 'hidden' | null>(null)
const price = ref(100)

const plain = <Value,>(value: Value): Value =>
  value && JSON.parse(JSON.stringify(value))

const onReady = (_: Chart, onCleanup: (cleanUp: () => void) => void) => {
  log.push('ready')
  onCleanup(() => log.push('gone'))
}

onMounted(() => {
  // The chart is there for whoever is around it.
  log.push(view.value?.chart ? 'effect with a chart' : 'effect without a chart')
  window.page = {
    chart: () => view.value?.chart,
    log,
    addBar: () => bars.value.push(barAt(bars.value.length)),
    paint: (color) => {
      drawings.value[0].color = color
    },
    drawings: () => plain(drawings.value),
    viewport: () => plain(viewport.value),
    look: (next) => {
      viewport.value = next
    },
    again: () => {
      round.value += 1
    },
    show: (is) => {
      isShown.value = is
    },
    moveBook: (next) => {
      price.value = next
    },
    renders: () => renders,
    setActivity: (mode) => {
      activity.value = mode
    },
    second: () => second.value?.chart,
  }
})
</script>

<template>
  <h1>Round {{ round }}</h1>
  <FastFinancialChart
    v-if="isShown"
    ref="view"
    v-model:drawings="drawings"
    v-model:indicators="indicators"
    v-model:viewport="viewport"
    style="height: 400px"
    :series="[{ id: 'A', bars }]"
    timeframe="1h"
    :theme="{ background: '#101010' }"
    @ready="onReady"
  >
    <Tool />
  </FastFinancialChart>
  <KeepAlive v-if="activity">
    <FastFinancialChart
      v-if="activity === 'visible'"
      ref="second"
      style="height: 200px"
      :series="[{ id: 'A', bars }]"
      timeframe="1h"
    />
  </KeepAlive>
  <DepthChart style="height: 120px" :data="depthAt(price)" />
</template>
