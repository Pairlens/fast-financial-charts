<script setup lang="ts">
import { useChart } from '@pairlens/fast-financial-charts-vue'

const emit = defineEmits<{ close: [] }>()

const chart = useChart()

const showAll = () => {
  chart.fitContent()
  emit('close')
}
</script>

<template>
  <div class="menu" role="menu">
    <button role="menuitem" @click="showAll">Show all bars</button>
    <button role="menuitem" @click="emit('close')">Never mind</button>
  </div>
</template>
