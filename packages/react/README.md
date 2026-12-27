# Fast Financial Charts for React

WebGL2 candlestick charts as a React component: 91 indicators, 42 drawing tools, 16 chart types and live prices. For React 19. Free and MIT licensed.

[Live demo](https://pairlens.finance/charts#play) · [Every option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) · [Example app](https://github.com/Pairlens/fast-financial-charts/tree/main/examples/react) · [Star it on GitHub](https://github.com/Pairlens/fast-financial-charts)

```bash
npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-react
```

The first package is the chart and knows nothing of React. This one is the component around it, about 1 kB.

```tsx
import { useEffect, useState } from 'react'
import { FastFinancialChart } from '@pairlens/fast-financial-charts-react'
import type { Chart, ChartBar } from '@pairlens/fast-financial-charts'

export function PairChart({ bars }: { bars: Array<ChartBar> }) {
  const [chart, setChart] = useState<Chart | null>(null)

  // Trades go straight to the chart: nothing renders for a price.
  useEffect(() => {
    if (chart) return listenToTrades('BTC-USD', chart.applyTick)
  }, [chart])

  return (
    <FastFinancialChart
      ref={setChart}
      style={{ height: 420 }} // it fills its element, so give that a height
      series={[{ id: 'BTC-USD', bars }]}
      timeframe="1h"
      indicators={[
        { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
      ]}
    />
  )
}
```

`listenToTrades` stands for your own feed. It returns how to stop.

## Props

Every [option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) is a prop with the same name. After a render the component compares what you passed with what it passed on, and tells the chart only what is different. Lists and objects written in place, like `indicators` above, are fine. The one thing to keep the same between renders is `bars`: a new array means new bars.

On top of those:

| Prop | What it is |
| --- | --- |
| `ref` | The [`Chart`](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#the-chart) itself, for prices and everything it can be asked |
| `onReady(chart)` | The same, once. May return a clean-up, like an effect |
| `className`, `style` | For the element around the chart |
| `renderHud(hud)` | What is under the pointer, in the top right corner of the plot |
| `renderTopBar(state)` | In the top left corner, with what the chart shows |
| `renderContextMenu(at, close)` | Where somebody right-clicked. A press elsewhere and Escape close it |
| `children` | Anything else to lay over the chart |

## Drawings, indicators and the window

People draw, scroll and pick tools, so the chart changes these options too: `drawings`, `indicators`, `viewport` and `activeTool`. Leave them out and the chart keeps them. To keep them yourself, take what it tells you:

```tsx
const [drawings, setDrawings] = useState<Array<DrawingObject>>([])

<FastFinancialChart
  drawings={drawings}
  onDrawingsChange={setDrawings}
  …
/>
```

A callback only ever says what the chart or its user changed, never what you have just passed, so this cannot go round in circles.

## Your own things on top

Components inside the chart can ask it. They render when the chart is there:

```tsx
<FastFinancialChart {...options}>
  <Toolbar />
</FastFinancialChart>

function Toolbar() {
  const chart = useChart()
  const tool = useChartState((state) => state.activeTool)
  return (
    <button
      aria-pressed={tool === 'line'}
      onClick={() => chart.setOptions({ activeTool: 'line' })}
    >
      Trend line
    </button>
  )
}
```

| Hook | Answers | Renders |
| --- | --- | --- |
| `useChart()` | The `Chart` | Never |
| `useChartState(select?)` | What the chart shows: window, indicators, drawings, tool, undo | When the part you select has changed |
| `useChartHud()` | The candle, drawing or custom bar under the pointer | At most once per frame |

A toolbar that stands outside the chart gets it from `ChartContext`:

```tsx
{chart && (
  <ChartContext value={chart}>
    <Toolbar />
  </ChartContext>
)}
<FastFinancialChart ref={setChart} … />
```

## Next.js and server rendering

The components are marked `'use client'` and render an empty box of the right size on the server. The chart is made when the page is in the browser. StrictMode, Fast Refresh and `<Activity>` are covered by tests in a real browser.

## Depth chart

```tsx
import { DepthChart } from '@pairlens/fast-financial-charts-react'

<DepthChart style={{ height: 240 }} data={{ bids, asks }} />
```
