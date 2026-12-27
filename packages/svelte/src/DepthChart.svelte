<script lang="ts" module>
  import type { ClassValue } from 'svelte/elements'
  import type { DepthChartOptions } from '@pairlens/fast-financial-charts/depth-chart'

  export type DepthChartProps = DepthChartOptions & {
    class?: ClassValue
    style?: string
  }
</script>

<!--
@component
The depth of an order book. It fills its element: give that a height.
-->
<script lang="ts">
  import { untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import { createDepthChart } from '@pairlens/fast-financial-charts/depth-chart'
  import type { DepthChartHandle } from '@pairlens/fast-financial-charts/depth-chart'
  import { copy } from './plain.svelte.js'

  let {
    data,
    theme,
    onHover,
    class: className,
    style,
  }: DepthChartProps = $props()

  let made = $state.raw<DepthChartHandle>()

  const mount: Attachment<HTMLDivElement> = (host) =>
    untrack(() => {
      const mounted = createDepthChart(host, {
        data: copy(data),
        theme: copy(theme),
        onHover: (info) => onHover?.(info),
      })
      made = mounted
      return mounted.destroy
    })

  $effect(() => made?.setOptions({ data: copy(data) }))
  $effect(() => made?.setOptions({ theme: copy(theme) }))
</script>

<div class={className} {style} {@attach mount}></div>
