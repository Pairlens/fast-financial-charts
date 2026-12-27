<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ChartSnapshotLite } from '@pairlens/fast-financial-charts'
  import { useChartState } from './chart-context.js'

  let { content }: { content: Snippet<[ChartSnapshotLite]> } = $props()

  const state = useChartState()
</script>

<div>{@render content(state.current)}</div>

<style>
  div {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 40;
  }
</style>
