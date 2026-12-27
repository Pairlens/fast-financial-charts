'use client'

import { useLayoutEffect, useRef } from 'react'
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
  const mounted = useRef<DepthChartHandle | null>(null)

  useLayoutEffect(() => {
    const chart = createDepthChart(host.current!, options)
    mounted.current = chart
    return () => {
      chart.destroy()
      mounted.current = null
    }
  }, [])

  useLayoutEffect(() => mounted.current?.sync(options))

  return <div ref={host} className={className} style={style} />
}
