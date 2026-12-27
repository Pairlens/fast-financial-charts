<script setup lang="ts">
import { useChartState } from '@pairlens/fast-financial-charts-vue'

// Anything inside the chart can ask it things.
const chart = useChartState()
</script>

<template>
  <span class="prices" data-testid="averages">
    {{ chart.indicators.length }} indicators
  </span>
</template>

<style scoped>
span {
  position: absolute;
  left: 8px;
  top: 8px;
}
</style>
