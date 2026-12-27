'use client'

import { useEffect, useRef, useState } from 'react'
import { resolveTheme } from '@pairlens/fast-financial-charts/theme'

import { useChart, useChartHud, useChartState } from './chart-context'
import type { ReactNode } from 'react'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartThemeInput,
} from '@pairlens/fast-financial-charts'

// Each of these listens by itself, so that a pointer that moves renders what
// follows it and not the component the chart is in.

export function Hud({
  render,
}: {
  render: (hud: ChartHudPayload) => ReactNode
}) {
  const hud = useChartHud()
  return (
    <div
      style={{
        position: 'absolute',
        top: 8,
        right: 82,
        zIndex: 40,
        pointerEvents: 'none',
      }}
    >
      {render(hud)}
    </div>
  )
}

export function TopBar({
  render,
}: {
  render: (state: ChartSnapshotLite) => ReactNode
}) {
  const state = useChartState()
  return (
    <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 40 }}>
      {render(state)}
    </div>
  )
}

export function ContextMenu({
  render,
  theme,
}: {
  render: (at: ChartContextMenuPayload, close: () => void) => ReactNode
  theme: ChartThemeInput | undefined
}) {
  const chart = useChart()
  const [at, setAt] = useState<ChartContextMenuPayload | null>(null)

  useEffect(
    () =>
      chart.subscribe((event) => {
        if (event.type === 'contextmenu') setAt(event.payload)
      }),
    [chart],
  )

  if (!at) return null
  const close = () => setAt(null)
  return (
    <OpenMenu at={at} close={close} zIndex={resolveTheme(theme).menuZ}>
      {render(at, close)}
    </OpenMenu>
  )
}

function OpenMenu({
  at,
  close,
  zIndex,
  children,
}: {
  at: ChartContextMenuPayload
  close: () => void
  zIndex: number
  children: ReactNode
}) {
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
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
      style={{ position: 'absolute', left: at.x, top: at.y, zIndex }}
    >
      {children}
    </div>
  )
}
