import { createEffect, createMemo, onSettled } from 'solid-js'
import { createDepthChart } from '@pairlens/fast-financial-charts/depth-chart'

import { plain } from './plain'
import type { JSX } from '@solidjs/web'
import type { Element } from 'solid-js'
import type {
  DepthChartHandle,
  DepthChartOptions,
} from '@pairlens/fast-financial-charts/depth-chart'

export type DepthChartProps = DepthChartOptions & {
  class?: JSX.ClassValue
  style?: JSX.CSSProperties | string
}

/** The depth of an order book. It fills its element: give that a height. */
export const DepthChart = (props: DepthChartProps): Element => {
  let host!: HTMLDivElement
  let chart: DepthChartHandle | undefined

  const data = createMemo(() => plain(props.data))
  const theme = createMemo(() => plain(props.theme))

  onSettled(() => {
    const made = createDepthChart(host, {
      data: data(),
      theme: theme(),
      onHover: (info) => props.onHover?.(info),
    })
    chart = made
    return () => {
      made.destroy()
      chart = undefined
    }
  })

  createEffect(data, (data) => chart?.setOptions({ data }))
  createEffect(theme, (theme) => chart?.setOptions({ theme }))

  return <div ref={host} class={props.class} style={props.style} />
}
