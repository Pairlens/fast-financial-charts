import { Show, createSignal, onSettled } from 'solid-js'
import { resolveTheme } from '@pairlens/fast-financial-charts/theme'

import { useChart, useChartHud, useChartState } from './chart-context'
import type { Accessor, Element } from 'solid-js'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartThemeInput,
} from '@pairlens/fast-financial-charts'

export const Hud = (props: {
  render: (hud: Accessor<ChartHudPayload>) => Element
}) => {
  const hud = useChartHud()
  return (
    <div
      style={{
        position: 'absolute',
        top: '8px',
        right: '82px',
        'z-index': 40,
        'pointer-events': 'none',
      }}
    >
      {props.render(hud)}
    </div>
  )
}

export const TopBar = (props: {
  render: (state: Accessor<ChartSnapshotLite>) => Element
}) => {
  const state = useChartState()
  return (
    <div
      style={{ position: 'absolute', top: '8px', left: '8px', 'z-index': 40 }}
    >
      {props.render(state)}
    </div>
  )
}

export const ContextMenu = (props: {
  render: (at: Accessor<ChartContextMenuPayload>, close: () => void) => Element
  theme: ChartThemeInput | undefined
}) => {
  const chart = useChart()
  const [at, setAt] = createSignal<ChartContextMenuPayload | null>(null)
  const close = () => setAt(null)

  onSettled(() =>
    chart.subscribe((event) => {
      if (event.type === 'contextmenu') setAt(event.payload)
    }),
  )

  return (
    <Show when={at()}>
      {(at) => (
        <OpenMenu at={at()} close={close} theme={props.theme}>
          {props.render(at, close)}
        </OpenMenu>
      )}
    </Show>
  )
}

const OpenMenu = (props: {
  at: ChartContextMenuPayload
  close: () => void
  theme: ChartThemeInput | undefined
  children: Element
}) => {
  let menu!: HTMLDivElement

  onSettled(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) props.close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  })

  return (
    <div
      ref={menu}
      style={{
        position: 'absolute',
        left: `${props.at.x}px`,
        top: `${props.at.y}px`,
        'z-index': resolveTheme(props.theme).menuZ,
      }}
    >
      {props.children}
    </div>
  )
}
