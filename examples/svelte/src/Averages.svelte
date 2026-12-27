<script lang="ts">
  import { useChartState } from '@pairlens/fast-financial-charts-svelte'

  // Anything inside the chart can ask it things.
  const chart = useChartState()
</script>

<span class="prices" data-testid="averages">
  {chart.current.indicators.length} indicators
</span>

<style>
  span {
    position: absolute;
    left: 8px;
    top: 8px;
  }
</style>
