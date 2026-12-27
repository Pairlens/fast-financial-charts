'use client'

import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { createChart, diffOptions } from '@pairlens/fast-financial-charts'

import { ChartContext } from './chart-context'
import { ContextMenu, Hud, TopBar } from './overlays'
import type { CSSProperties, ReactNode, Ref } from 'react'
import type {
  Chart,
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartOptions,
  ChartSnapshotLite,
} from '@pairlens/fast-financial-charts'

export type FastFinancialChartProps = ChartOptions & {
  /** The chart itself, for prices as they come in and all it can be asked. */
  ref?: Ref<Chart>
  className?: string
  style?: CSSProperties
  /**
   * The chart is there. What it returns is called before the chart goes, like
   * the clean-up of an effect.
   */
  onReady?: (chart: Chart) => void | (() => void)
  /** What is under the pointer, in the top right corner of the plot. */
  renderHud?: (hud: ChartHudPayload) => ReactNode
  /** In the top left corner. Gets what the chart shows. */
  renderTopBar?: (state: ChartSnapshotLite) => ReactNode
  /** Where somebody right-clicked. Closes with a press elsewhere and Escape. */
  renderContextMenu?: (
    at: ChartContextMenuPayload,
    close: () => void,
  ) => ReactNode
  /**
   * Anything else to lay over the chart, which is there when they render:
   * `useChart`, `useChartHud` and `useChartState` work in them.
   */
  children?: ReactNode
}

/** A chart that fills its element: give that a height. */
export function FastFinancialChart({
  ref,
  className,
  style,
  onReady,
  renderHud,
  renderTopBar,
  renderContextMenu,
  children,
  ...options
}: FastFinancialChartProps) {
  const host = useRef<HTMLDivElement>(null)
  const mounted = useRef<{ chart: Chart; options: ChartOptions } | null>(null)
  const [chart, setChart] = useState<Chart | null>(null)

  // Layout effects, so that the chart is there before anything is painted and
  // for every effect of the components around it. Each run makes a chart of its
  // own: StrictMode, Fast Refresh and <Activity> run them again.
  useLayoutEffect(() => {
    const made = createChart(host.current!, options)
    mounted.current = { chart: made, options }
    setChart(made)
    const cleanUp = onReady?.(made)
    return () => {
      cleanUp?.()
      made.destroy()
      mounted.current = null
      setChart(null)
    }
  }, [])

  useImperativeHandle(ref, () => mounted.current!.chart, [])

  // After every render: what is new in the options is found by comparing them.
  useLayoutEffect(() => {
    const now = mounted.current
    if (!now || now.options === options) return
    const patch = diffOptions(now.options, options)
    now.options = options
    if (patch) now.chart.setOptions(patch)
  })

  return (
    <div className={className} style={style}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div ref={host} style={{ width: '100%', height: '100%' }} />
        {chart && (
          <ChartContext value={chart}>
            {renderTopBar && <TopBar render={renderTopBar} />}
            {renderHud && <Hud render={renderHud} />}
            {renderContextMenu && (
              <ContextMenu render={renderContextMenu} theme={options.theme} />
            )}
            {children}
          </ChartContext>
        )}
      </div>
    </div>
  )
}
