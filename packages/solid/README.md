# Fast Financial Charts for Solid

WebGL2 candlestick charts as a Solid component: 91 indicators, 42 drawing tools, 16 chart types and live prices. For Solid 2. Free and MIT licensed.

[Live demo](https://pairlens.finance/charts#play) · [Every option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) · [Example app](https://github.com/Pairlens/fast-financial-charts/tree/main/examples/solid) · [Star it on GitHub](https://github.com/Pairlens/fast-financial-charts)

```bash
npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-solid
```

The first package is the chart and knows nothing of Solid. This one is the component around it, about 2 kB.

```tsx
import { FastFinancialChart } from '@pairlens/fast-financial-charts-solid'
import type { ChartBar } from '@pairlens/fast-financial-charts'

export const PairChart = (props: { bars: Array<ChartBar> }) => (
  <FastFinancialChart
    style={{ height: '420px' }} // it fills its element, so give that a height
    series={[{ id: 'BTC-USD', bars: props.bars }]}
    timeframe="1h"
    indicators={[
      { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
    ]}
    // Trades go straight to the chart. What this returns is the clean-up.
    onReady={(chart) => listenToTrades('BTC-USD', chart.applyTick)}
  />
)
```

`listenToTrades` stands for your own feed. It returns how to stop.

## Props

Every [option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) is a prop with the same name. When a signal behind one changes, the component tells the chart what is different and nothing else. Stores work too, changed in place or not. Bars are best kept in a signal: those go to the chart as they are, a store has to be copied first.

On top of those:

| Prop | What it is |
| --- | --- |
| `ref` | The [`Chart`](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#the-chart) itself, for prices and everything it can be asked |
| `onReady(chart)` | The same, once. May return a clean-up |
| `class`, `style` | For the element around the chart |
| `renderHud(hud)` | What is under the pointer, in the top right corner of the plot. `hud` is a signal |
| `renderTopBar(state)` | In the top left corner, with a signal of what the chart shows |
| `renderContextMenu(at, close)` | Where somebody right-clicked. A press elsewhere and Escape close it |
| `children` | Anything else to lay over the chart |

## Drawings, indicators and the window

People draw, scroll and pick tools, so the chart changes these options too: `drawings`, `indicators`, `viewport` and `activeTool`. Leave them out and the chart keeps them. To keep them yourself, take what it tells you:

```tsx
const [drawings, setDrawings] = createSignal<Array<DrawingObject>>([])

<FastFinancialChart
  drawings={drawings()}
  onDrawingsChange={(next) => setDrawings(next)}
  …
/>
```

## Your own things on top

Components inside the chart can ask it. They are made when the chart is there:

```tsx
<FastFinancialChart {...options}>
  <Toolbar />
</FastFinancialChart>

const Toolbar = () => {
  const chart = useChart()
  const state = useChartState()
  return (
    <button
      aria-pressed={state().activeTool === 'line' ? 'true' : 'false'}
      onClick={() => chart.setOptions({ activeTool: 'line' })}
    >
      Trend line
    </button>
  )
}
```

| Function | Answers |
| --- | --- |
| `useChart()` | The `Chart` |
| `useChartState()` | A signal of what the chart shows: window, indicators, drawings, tool, undo |
| `useChartHud()` | A signal of the candle, drawing or custom bar under the pointer |

A toolbar that stands outside the chart gets it from `ChartContext`:

```tsx
const [chart, setChart] = createSignal<Chart>()

<Show when={chart()} keyed>
  {(chart) => (
    <ChartContext value={chart}>
      <Toolbar />
    </ChartContext>
  )}
</Show>
<FastFinancialChart ref={setChart} … />
```

## Server rendering

The component renders an empty box of the right size on the server. The chart is made when the page is in the browser. The package brings its JSX under the `solid` condition, so your build compiles it for the server, for hydration or for the browser alone, whichever you need.

## Depth chart

```tsx
import { DepthChart } from '@pairlens/fast-financial-charts-solid'

<DepthChart style={{ height: '240px' }} data={{ bids: bids(), asks: asks() }} />
```
