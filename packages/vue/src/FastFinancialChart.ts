import {
  computed,
  defineComponent,
  h,
  markRaw,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from 'vue'
import { createChart } from '@pairlens/fast-financial-charts'

import { ContextMenu, Hud, TopBar } from './overlays'
import { copy, copySeries } from './plain'
import { provideChart } from './use-chart'
import type { DefineSetupFnComponent, SlotsType } from 'vue'
import type {
  Chart,
  ChartHudPayload,
  ChartOptions,
  ChartSnapshotLite,
  ChartViewport,
  DrawingObject,
  DrawingToolType,
  IndicatorInstance,
} from '@pairlens/fast-financial-charts'
import type { ContextMenuSlot } from './overlays'

type Callbacks = Pick<ChartOptions, Extract<keyof ChartOptions, `on${string}`>>

/** `onDrawingsChange` of the chart is `@drawings-change` here. */
type EventsOfChart = {
  [Name in keyof Callbacks as Name extends `on${infer Event}`
    ? Uncapitalize<Event>
    : never]-?: NonNullable<Callbacks[Name]>
}

/** Every option of the chart but its callbacks, which are events. */
export type FastFinancialChartProps = Omit<ChartOptions, keyof Callbacks>

export type FastFinancialChartEmits = EventsOfChart & {
  /**
   * The chart is there. What `onCleanup` is given is called before the chart
   * goes, as in a `watch`.
   */
  ready: (chart: Chart, onCleanup: (cleanUp: () => void) => void) => void
  // For `v-model`: what people and agents change on the chart.
  'update:drawings': (drawings: Array<DrawingObject>) => void
  'update:indicators': (indicators: Array<IndicatorInstance>) => void
  'update:viewport': (viewport: ChartViewport) => void
  'update:activeTool': (tool: DrawingToolType | null) => void
}

export type FastFinancialChartSlots = {
  /**
   * Anything to lay over the chart, which is there when they are set up:
   * `useChart`, `useChartHud` and `useChartState` work in them.
   */
  default: Record<string, never>
  /** What is under the pointer, in the top right corner of the plot. */
  hud: ChartHudPayload
  /** In the top left corner. Gets what the chart shows. */
  'top-bar': ChartSnapshotLite
  /** Where somebody right-clicked. Closes with a press elsewhere and Escape. */
  'context-menu': ContextMenuSlot
}

/** What a template ref to the component has. */
export type FastFinancialChartExposed = {
  /** The chart itself, for prices as they come in and all it can be asked. */
  chart: Chart | null
}

// Vue wants the names while it runs, and the types see to it that none is
// missing.
const PROPS = {
  series: true,
  timeframe: true,
  chartType: true,
  compareMode: true,
  priceScaleMode: true,
  priceScale: true,
  timeScale: true,
  baselineConfig: true,
  histogramConfig: true,
  watermark: true,
  crosshairConfig: true,
  localization: true,
  indicators: true,
  drawings: true,
  drawingMarks: true,
  drawingStyleDefaults: true,
  activeTool: true,
  viewport: true,
  defaultViewport: true,
  theme: true,
  performance: true,
  interaction: true,
  plugins: true,
  panes: true,
  customSeries: true,
  snapshotThrottleMs: true,
} satisfies Record<keyof FastFinancialChartProps, true>

const EVENTS = {
  ready: true,
  'update:drawings': true,
  'update:indicators': true,
  'update:viewport': true,
  'update:activeTool': true,
  viewportChange: true,
  drawingsChange: true,
  indicatorsChange: true,
  activeToolChange: true,
  requestTextInput: true,
  event: true,
  contextMenu: true,
  hudUpdate: true,
  click: true,
  dblClick: true,
  crosshairMove: true,
  visibleTimeRangeChange: true,
  sizeChange: true,
  snapshot: true,
} satisfies Record<keyof FastFinancialChartEmits, true>

const namesOf = <Names extends object>(names: Names) =>
  Object.keys(names) as Array<string & keyof Names>

// `@snapshot` as a prop too, because the chart only writes snapshots when
// somebody listens.
type Props = FastFinancialChartProps & Pick<ChartOptions, 'onSnapshot'>

/** Vue cannot infer what a component written without a template exposes. */
type Component = DefineSetupFnComponent<
  FastFinancialChartProps,
  FastFinancialChartEmits,
  SlotsType<FastFinancialChartSlots>
>

const FILL = { width: '100%', height: '100%' }
const PLOT = { ...FILL, position: 'relative' } as const

/**
 * A chart that fills its element: give that a height.
 *
 * ```vue
 * <FastFinancialChart class="chart" :series timeframe="1h" v-model:drawings="drawings" />
 * ```
 */
export const FastFinancialChart = defineComponent<
  Props,
  FastFinancialChartEmits,
  string,
  SlotsType<FastFinancialChartSlots>
>(
  (props, { emit, expose, slots }) => {
    const host = shallowRef<HTMLDivElement>()
    const chart = shallowRef<Chart | null>(null)
    expose({ chart })
    provideChart(chart)

    // Whoever listens may keep what the chart tells in a `ref` and change it
    // there, so they get lists of their own.
    const callbacks: Required<Omit<Callbacks, 'onSnapshot'>> = {
      onDrawingsChange: (next, reason) => {
        const drawings = copy(next)
        emit('update:drawings', drawings)
        emit('drawingsChange', drawings, reason)
      },
      onIndicatorsChange: (next) => {
        const indicators = copy(next)
        emit('update:indicators', indicators)
        emit('indicatorsChange', indicators)
      },
      onViewportChange: (next) => {
        const viewport = copy(next)
        emit('update:viewport', viewport)
        emit('viewportChange', viewport)
      },
      onActiveToolChange: (tool) => {
        emit('update:activeTool', tool)
        emit('activeToolChange', tool)
      },
      onRequestTextInput: (id, text) => emit('requestTextInput', id, text),
      onEvent: (event) => emit('event', event),
      onContextMenu: (at) => emit('contextMenu', at),
      onHudUpdate: (hud) => emit('hudUpdate', hud),
      onClick: (at) => emit('click', at),
      onDblClick: (at) => emit('dblClick', at),
      onCrosshairMove: (at) => emit('crosshairMove', at),
      onVisibleTimeRangeChange: (range) => emit('visibleTimeRangeChange', range),
      onSizeChange: (size) => emit('sizeChange', size),
    }
    const onSnapshot = (snapshot: ChartSnapshotLite) =>
      emit('snapshot', snapshot)

    // By themselves, so that scrolling does not go through the bars again.
    const series = computed(() => copySeries(props.series))
    const customSeries = computed(
      () => props.customSeries && copySeries(props.customSeries),
    )
    const options = computed<ChartOptions>(() => {
      const { series: _, customSeries: __, plugins, ...others } = props
      return {
        ...copy(others),
        ...callbacks,
        onSnapshot: props.onSnapshot && onSnapshot,
        plugins,
        series: series.value,
        customSeries: customSeries.value,
      }
    })

    const cleanUps: Array<() => void> = []
    onMounted(() => {
      // Raw, so that it stays one chart in whatever `ref` it is put.
      const made = markRaw(createChart(host.value!, options.value))
      chart.value = made
      emit('ready', made, (cleanUp) => cleanUps.push(cleanUp))
    })
    onUnmounted(() => {
      for (const cleanUp of cleanUps) cleanUp()
      chart.value?.destroy()
      chart.value = null
    })

    // The chart finds out by itself what is new in them.
    watch(options, (next) => chart.value?.sync(next), { flush: 'post' })

    const over = () => [
      slots['top-bar'] && h(TopBar, null, { default: slots['top-bar'] }),
      slots.hud && h(Hud, null, { default: slots.hud }),
      slots['context-menu'] &&
        h(
          ContextMenu,
          { theme: props.theme },
          { default: slots['context-menu'] },
        ),
      slots.default?.({}),
    ]

    return () =>
      h('div', [
        h('div', { style: PLOT }, [
          h('div', { ref: host, style: FILL }),
          chart.value && over(),
        ]),
      ])
  },
  {
    name: 'FastFinancialChart',
    props: [...namesOf(PROPS), 'onSnapshot'],
    emits: namesOf(EVENTS),
  },
) as new (
  ...args: ConstructorParameters<Component>
) => InstanceType<Component> & FastFinancialChartExposed
