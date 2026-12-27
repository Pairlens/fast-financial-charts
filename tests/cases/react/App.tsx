import { Activity, useEffect, useRef, useState } from 'react'
import {
  DepthChart,
  FastFinancialChart,
  useChartState,
} from '@pairlens/fast-financial-charts-react'
import type { Chart, ChartViewport } from '@pairlens/fast-financial-charts'

import {
  barAt,
  depthAt,
  firstBars,
  firstDrawings,
  firstIndicators,
} from '../shared'

const log: Array<string> = []
let renders = 0

export function App() {
  renders += 1
  const chart = useRef<Chart>(null)
  const [bars, setBars] = useState(firstBars)
  const [drawings, setDrawings] = useState(firstDrawings)
  const [viewport, setViewport] = useState<ChartViewport>()
  const [round, setRound] = useState(0)
  const [isShown, setIsShown] = useState(true)
  const [activity, setActivity] = useState<'visible' | 'hidden' | null>(null)
  const second = useRef<Chart>(null)
  const [price, setPrice] = useState(100)

  useEffect(() => {
    // The chart is there for the effects around it.
    log.push(chart.current ? 'effect with a chart' : 'effect without a chart')
  }, [])

  useEffect(() => {
    window.page = {
      chart: () => chart.current,
      log,
      addBar: () => setBars((before) => [...before, barAt(before.length)]),
      paint: (color) =>
        setDrawings((before) => before.map((one) => ({ ...one, color }))),
      drawings: () => drawings,
      viewport: () => viewport,
      look: setViewport,
      again: () => setRound((before) => before + 1),
      show: setIsShown,
      moveBook: setPrice,
      renders: () => renders,
      setActivity,
      second: () => second.current,
    }
  })

  return (
    <>
      <h1>Round {round}</h1>
      {isShown && (
        <FastFinancialChart
          ref={chart}
          style={{ height: 400 }}
          series={[{ id: 'A', bars }]}
          timeframe="1h"
          indicators={firstIndicators()}
          theme={{ background: '#101010' }}
          drawings={drawings}
          onDrawingsChange={setDrawings}
          viewport={viewport}
          onViewportChange={setViewport}
          onReady={() => {
            log.push('ready')
            return () => log.push('gone')
          }}
        >
          <Tool />
        </FastFinancialChart>
      )}
      {activity && (
        <Activity mode={activity}>
          <FastFinancialChart
            ref={second}
            style={{ height: 200 }}
            series={[{ id: 'A', bars }]}
            timeframe="1h"
          />
        </Activity>
      )}
      <DepthChart style={{ height: 120 }} data={depthAt(price)} />
    </>
  )
}

let toolRenders = 0

function Tool() {
  toolRenders += 1
  const tool = useChartState((state) => state.activeTool)
  return (
    <p data-testid="tool" data-renders={toolRenders}>
      {tool ?? 'none'}
    </p>
  )
}
