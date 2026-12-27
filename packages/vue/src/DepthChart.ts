import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from 'vue'
import { createDepthChart } from '@pairlens/fast-financial-charts/depth-chart'

import { copy } from './plain'
import type {
  DepthChartHandle,
  DepthChartHoverInfo,
  DepthChartOptions,
} from '@pairlens/fast-financial-charts/depth-chart'

export type DepthChartProps = Omit<DepthChartOptions, 'onHover'>

export type DepthChartEmits = {
  /** The levels under the pointer. Null when it leaves. */
  hover: (info: DepthChartHoverInfo | null) => void
}

/** The depth of an order book. It fills its element: give that a height. */
export const DepthChart = defineComponent<DepthChartProps, DepthChartEmits>(
  (props, { emit }) => {
    const host = shallowRef<HTMLDivElement>()
    let chart: DepthChartHandle | undefined

    const options = computed<DepthChartOptions>(() => ({
      data: copy(props.data),
      theme: copy(props.theme),
      onHover: (info) => emit('hover', info),
    }))

    onMounted(() => {
      chart = createDepthChart(host.value!, options.value)
    })
    onUnmounted(() => chart?.destroy())
    watch(options, (next) => chart?.sync(next), { flush: 'post' })

    return () => h('div', { ref: host })
  },
  { name: 'DepthChart', props: ['data', 'theme'], emits: ['hover'] },
)
