import { Show, createSignal } from 'solid-js'
import {
  FastFinancialChart,
  useChart,
  useChartState,
} from '@pairlens/fast-financial-charts-solid'
import type {
  ChartHudPayload,
  ChartType,
  DrawingObject,
  DrawingToolType,
} from '@pairlens/fast-financial-charts'

import { formatPrice, listenToTrades, loadBars } from '../../shared/market'

const PAIR = 'BTC-USD'
const bars = loadBars()

export const App = () => {
  const [isOpen, setIsOpen] = createSignal(true)
  const [chartType, setChartType] = createSignal<ChartType>('candles')
  const [hasAverage, setHasAverage] = createSignal(false)
  const [activeTool, setActiveTool] = createSignal<DrawingToolType | null>(null)
  const [drawings, setDrawings] = createSignal<Array<DrawingObject>>([])

  return (
    <main>
      <div class="toolbar">
        <h1>{PAIR}</h1>
        <select
          aria-label="Chart type"
          value={chartType()}
          onChange={(event) =>
            setChartType(event.currentTarget.value as ChartType)
          }
        >
          <option value="candles">Candles</option>
          <option value="line">Line</option>
          <option value="area">Area</option>
        </select>
        <button
          aria-pressed={hasAverage() ? 'true' : 'false'}
          onClick={() => setHasAverage((has) => !has)}
        >
          Moving average
        </button>
        <button
          aria-pressed={activeTool() === 'hline' ? 'true' : 'false'}
          onClick={() => setActiveTool('hline')}
        >
          Draw a level
        </button>
        <button disabled={!drawings().length} onClick={() => setDrawings([])}>
          Clear
        </button>
        <button onClick={() => setIsOpen((is) => !is)}>
          {isOpen() ? 'Close' : 'Open'}
        </button>
        <output>{drawings().length} drawn</output>
      </div>

      <Show when={isOpen()}>
        <FastFinancialChart
          class="chart"
          series={[{ id: PAIR, bars }]}
          timeframe="1h"
          chartType={chartType()}
          indicators={
            hasAverage()
              ? [{ type: 'EMA', seriesId: PAIR, params: { length: 20 } }]
              : []
          }
          interaction={{ drawingToolMode: 'single-use' }}
          activeTool={activeTool()}
          onActiveToolChange={setActiveTool}
          drawings={drawings()}
          onDrawingsChange={(next) => setDrawings(next)}
          // Trades go straight to the chart: nothing on the page runs for one.
          onReady={(chart) =>
            listenToTrades(PAIR, bars.at(-1)!.close, chart.applyTick)
          }
          renderHud={(hud) => <Prices bar={hud().hoveredBar} />}
          renderContextMenu={(_at, close) => <Menu close={close} />}
        >
          <Averages />
        </FastFinancialChart>
      </Show>
    </main>
  )
}

const Prices = (props: { bar: ChartHudPayload['hoveredBar'] }) => (
  <p class="prices" data-testid="prices">
    {props.bar
      ? `O ${formatPrice(props.bar.open)}  C ${formatPrice(props.bar.close)}`
      : 'Move over the chart'}
  </p>
)

/** Anything inside the chart can ask it things. */
const Averages = () => {
  const state = useChartState()
  return (
    <span
      class="prices"
      data-testid="averages"
      style={{ position: 'absolute', left: '8px', top: '8px' }}
    >
      {state().indicators.length} indicators
    </span>
  )
}

const Menu = (props: { close: () => void }) => {
  const chart = useChart()
  const showAll = () => {
    chart.fitContent()
    props.close()
  }
  return (
    <div class="menu" role="menu">
      <button role="menuitem" onClick={showAll}>
        Show all bars
      </button>
      <button role="menuitem" onClick={() => props.close()}>
        Never mind
      </button>
    </div>
  )
}
