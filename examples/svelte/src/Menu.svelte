<script lang="ts">
  import { useChart } from '@pairlens/fast-financial-charts-svelte'

  let { close }: { close: () => void } = $props()

  const chart = useChart()

  const showAll = () => {
    chart.fitContent()
    close()
  }
</script>

<div class="menu" role="menu">
  <button role="menuitem" onclick={showAll}>Show all bars</button>
  <button role="menuitem" onclick={close}>Never mind</button>
</div>
