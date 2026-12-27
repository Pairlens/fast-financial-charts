'use client'

import { useLayoutEffect, useRef } from 'react'
import { diffOptions } from '@pairlens/fast-financial-charts'
import { createDepthChart } from '@pairlens/fast-financial-charts/depth-chart'

import type { CSSProperties } from 'react'
import type {
  DepthChartHandle,
  DepthChartOptions,
} from '@pairlens/fast-financial-charts/depth-chart'

export type DepthChartProps = DepthChartOptions & {
  className?: string
  style?: CSSProperties
}

/** The depth of an order book. It fills its element: give that a height. */
export function DepthChart({ className, style, ...options }: DepthChartProps) {
  const host = useRef<HTMLDivElement>(null)
  const mounted = useRef<{
    chart: DepthChartHandle
    options: DepthChartOptions
  } | null>(null)

  useLayoutEffect(() => {
    const chart = createDepthChart(host.current!, options)
    mounted.current = { chart, options }
    return () => {
      chart.destroy()
      mounted.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const now = mounted.current
    if (!now || now.options === options) return
    const patch = diffOptions(now.options, options)
    now.options = options
    if (patch) now.chart.setOptions(patch)
  })

  return <div ref={host} className={className} style={style} />
}
