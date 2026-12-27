<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ChartHudPayload } from '@pairlens/fast-financial-charts'
  import { useChartHud } from './chart-context.js'

  let { content }: { content: Snippet<[ChartHudPayload]> } = $props()

  const hud = useChartHud()
</script>

<div>{@render content(hud.current)}</div>

<style>
  div {
    position: absolute;
    top: 8px;
    right: 82px;
    z-index: 40;
    pointer-events: none;
  }
</style>
