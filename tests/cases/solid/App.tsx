import { Show, createSignal, createStore, snapshot } from 'solid-js'
import {
  DepthChart,
  FastFinancialChart,
  useChartState,
} from '@pairlens/fast-financial-charts-solid'
import type { Chart, ChartViewport } from '@pairlens/fast-financial-charts'

import {
  barAt,
  depthAt,
  firstBars,
  firstDrawings,
  firstIndicators,
} from '../shared'

const log: Array<string> = []

export const App = () => {
  const [chart, setChart] = createSignal<Chart>()
  // A store on purpose, down to every bar.
  const [kept, setKept] = createStore({
    bars: firstBars(),
    drawings: firstDrawings(),
    indicators: firstIndicators(),
  })
  const [viewport, setViewport] = createSignal<ChartViewport>()
  const [round, setRound] = createSignal(0)
  const [isShown, setIsShown] = createSignal(true)
  const [price, setPrice] = createSignal(100)

  if (typeof window !== 'undefined') {
    window.page = {
      chart: () => (isShown() ? chart() : null),
      log,
      addBar: () =>
        setKept((draft) => {
          draft.bars.push(barAt(draft.bars.length))
        }),
      paint: (color) =>
        setKept((draft) => {
          draft.drawings[0].color = color
        }),
      drawings: () => snapshot(kept.drawings),
      viewport,
      look: setViewport,
      again: () => setRound((before) => before + 1),
      show: setIsShown,
      moveBook: setPrice,
    }
  }

  return (
    <>
      <h1>Round {round()}</h1>
      <Show when={isShown()}>
        <FastFinancialChart
          ref={[setChart, () => log.push('effect with a chart')]}
          style={{ height: '400px' }}
          series={[{ id: 'A', bars: kept.bars }]}
          timeframe="1h"
          theme={{ background: '#101010' }}
          indicators={kept.indicators}
          drawings={kept.drawings}
          onDrawingsChange={(next) =>
            setKept((draft) => {
              draft.drawings = next
            })
          }
          viewport={viewport()}
          onViewportChange={(next) => setViewport(next)}
          onReady={() => {
            log.push('ready')
            return () => log.push('gone')
          }}
        >
          <Tool />
        </FastFinancialChart>
      </Show>
      <DepthChart style={{ height: '120px' }} data={depthAt(price())} />
    </>
  )
}

const Tool = () => {
  const state = useChartState()
  return <p data-testid="tool">{state().activeTool ?? 'none'}</p>
}
