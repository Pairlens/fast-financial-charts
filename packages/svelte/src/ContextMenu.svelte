<script lang="ts">
  import type { Snippet } from 'svelte'
  import type {
    ChartContextMenuPayload,
    ChartThemeInput,
  } from '@pairlens/fast-financial-charts'
  import { resolveTheme } from '@pairlens/fast-financial-charts/theme'
  import { useChart } from './chart-context.js'

  let {
    content,
    theme,
  }: {
    content: Snippet<[ChartContextMenuPayload, () => void]>
    theme: ChartThemeInput | undefined
  } = $props()

  const chart = useChart()
  let at = $state.raw<ChartContextMenuPayload | null>(null)
  let menu = $state.raw<HTMLDivElement>()

  $effect(() =>
    chart.subscribe((event) => {
      if (event.type === 'contextmenu') at = event.payload
    }),
  )

  const close = () => {
    at = null
  }
</script>

<svelte:document
  onpointerdown={(event) => {
    if (at && !menu?.contains(event.target as Node)) close()
  }}
  onkeydown={(event) => {
    if (event.key === 'Escape') close()
  }}
/>

{#if at}
  <div
    bind:this={menu}
    style:left="{at.x}px"
    style:top="{at.y}px"
    style:z-index={resolveTheme(theme).menuZ}
  >
    {@render content(at, close)}
  </div>
{/if}

<style>
  div {
    position: absolute;
  }
</style>
