<script setup lang="ts">
import { computed } from 'vue'
import { useChartState } from '@pairlens/fast-financial-charts-vue'

const state = useChartState()
const tool = computed(() => state.value.activeTool)

let renders = 0
const count = () => (renders += 1)
</script>

<template>
  <p data-testid="tool" :data-renders="count()">{{ tool ?? 'none' }}</p>
</template>
