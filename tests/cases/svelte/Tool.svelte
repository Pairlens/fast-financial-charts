<script lang="ts">
  import { useChartState } from '@pairlens/fast-financial-charts-svelte'

  const chart = useChartState()
</script>

<p data-testid="tool">{chart.current.activeTool ?? 'none'}</p>
