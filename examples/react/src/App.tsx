import { useEffect, useState } from 'react'
import {
  FastFinancialChart,
  useChart,
  useChartState,
} from '@pairlens/fast-financial-charts-react'
import type {
  Chart,
  ChartHudPayload,
  ChartType,
  DrawingObject,
  DrawingToolType,
} from '@pairlens/fast-financial-charts'

import { formatPrice, listenToTrades, loadBars } from '../../shared/market'

const PAIR = 'BTC-USD'
const bars = loadBars()
const series = [{ id: PAIR, bars }]
/** Back to the pointer after one drawing. */
const interaction = { drawingToolMode: 'single-use' as const }

export function App() {
  const [chart, setChart] = useState<Chart | null>(null)
  const [isOpen, setIsOpen] = useState(true)
  const [chartType, setChartType] = useState<ChartType>('candles')
  const [hasAverage, setHasAverage] = useState(false)
  const [activeTool, setActiveTool] = useState<DrawingToolType | null>(null)
  const [drawings, setDrawings] = useState<Array<DrawingObject>>([])

  // Trades go straight to the chart: nothing renders for a price.
  useEffect(() => {
    if (chart) return listenToTrades(PAIR, bars.at(-1)!.close, chart.applyTick)
  }, [chart])

  return (
    <main>
      <div className="toolbar">
        <h1>{PAIR}</h1>
        <select
          aria-label="Chart type"
          value={chartType}
          onChange={(event) => setChartType(event.target.value as ChartType)}
        >
          <option value="candles">Candles</option>
          <option value="line">Line</option>
          <option value="area">Area</option>
        </select>
        <button
          aria-pressed={hasAverage}
          onClick={() => setHasAverage(!hasAverage)}
        >
          Moving average
        </button>
        <button
          aria-pressed={activeTool === 'hline'}
          onClick={() => setActiveTool('hline')}
        >
          Draw a level
        </button>
        <button disabled={!drawings.length} onClick={() => setDrawings([])}>
          Clear
        </button>
        <button onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? 'Close' : 'Open'}
        </button>
        <output>{drawings.length} drawn</output>
      </div>

      {isOpen && (
        <FastFinancialChart
          ref={setChart}
          className="chart"
          series={series}
          timeframe="1h"
          chartType={chartType}
          indicators={
            hasAverage
              ? [{ type: 'EMA', seriesId: PAIR, params: { period: 20 } }]
              : []
          }
          interaction={interaction}
          activeTool={activeTool}
          onActiveToolChange={setActiveTool}
          drawings={drawings}
          onDrawingsChange={setDrawings}
          renderHud={(hud) => <Prices bar={hud.hoveredBar} />}
          renderContextMenu={(_at, close) => <Menu close={close} />}
        >
          <Averages />
        </FastFinancialChart>
      )}
    </main>
  )
}

function Prices({ bar }: { bar: ChartHudPayload['hoveredBar'] }) {
  return (
    <p className="prices" data-testid="prices">
      {bar
        ? `O ${formatPrice(bar.open)}  C ${formatPrice(bar.close)}`
        : 'Move over the chart'}
    </p>
  )
}

/** Anything inside the chart can ask it things. */
function Averages() {
  const count = useChartState((state) => state.indicators.length)
  return (
    <span
      className="prices"
      data-testid="averages"
      style={{ position: 'absolute', left: 8, top: 8 }}
    >
      {count} indicators
    </span>
  )
}

function Menu({ close }: { close: () => void }) {
  const chart = useChart()
  const showAll = () => {
    chart.fitContent()
    close()
  }
  return (
    <div className="menu" role="menu">
      <button role="menuitem" onClick={showAll}>
        Show all bars
      </button>
      <button role="menuitem" onClick={close}>
        Never mind
      </button>
    </div>
  )
}
