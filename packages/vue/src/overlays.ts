import { defineComponent, h, onScopeDispose, shallowRef, watch } from 'vue'
import { resolveTheme } from '@pairlens/fast-financial-charts/theme'

import { useChart, useChartHud, useChartState } from './use-chart'
import type { PropType, SlotsType } from 'vue'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartThemeInput,
} from '@pairlens/fast-financial-charts'

// Each of these listens by itself, so that a pointer that moves renders what
// follows it and not the component the chart is in.

export const Hud = defineComponent({
  name: 'ChartHud',
  slots: Object as SlotsType<{ default: ChartHudPayload }>,
  setup(_, { slots }) {
    const hud = useChartHud()
    const style = {
      position: 'absolute',
      top: '8px',
      right: '82px',
      zIndex: 40,
      pointerEvents: 'none',
    } as const
    return () => h('div', { style }, slots.default(hud.value))
  },
})

export const TopBar = defineComponent({
  name: 'ChartTopBar',
  slots: Object as SlotsType<{ default: ChartSnapshotLite }>,
  setup(_, { slots }) {
    const state = useChartState()
    const style = {
      position: 'absolute',
      top: '8px',
      left: '8px',
      zIndex: 40,
    } as const
    return () => h('div', { style }, slots.default(state.value))
  },
})

/** Where somebody right-clicked, and how to close what opened there. */
export type ContextMenuSlot = { at: ChartContextMenuPayload; close: () => void }

export const ContextMenu = defineComponent({
  name: 'ChartContextMenu',
  props: { theme: Object as PropType<ChartThemeInput> },
  slots: Object as SlotsType<{ default: ContextMenuSlot }>,
  setup(props, { slots }) {
    const chart = useChart()
    const at = shallowRef<ChartContextMenuPayload | null>(null)
    const menu = shallowRef<HTMLDivElement>()
    const close = () => {
      at.value = null
    }

    onScopeDispose(
      chart.subscribe((event) => {
        if (event.type === 'contextmenu') at.value = event.payload
      }),
    )

    watch(at, (isOpen, _, onCleanup) => {
      if (!isOpen) return
      const listening = new AbortController()
      const { signal } = listening
      onCleanup(() => listening.abort())
      const onPointerDown = (event: PointerEvent) => {
        if (!menu.value?.contains(event.target as Node)) close()
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') close()
      }
      document.addEventListener('pointerdown', onPointerDown, { signal })
      document.addEventListener('keydown', onKeyDown, { signal })
    })

    return () => {
      if (!at.value) return null
      const style = {
        position: 'absolute',
        left: `${at.value.x}px`,
        top: `${at.value.y}px`,
        zIndex: resolveTheme(props.theme).menuZ,
      } as const
      const content = slots.default({ at: at.value, close })
      return h('div', { ref: menu, style }, content)
    }
  },
})
