# Fast Financial Charts for Angular

WebGL2 candlestick charts as an Angular component: 91 indicators, 42 drawing tools, 16 chart types and live prices. For Angular 21 and newer, standalone, with signals, and with or without zone.js. Free and MIT licensed.

[Live demo](https://pairlens.finance/charts#play) · [Every option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) · [Example app](https://github.com/Pairlens/fast-financial-charts/tree/main/examples/angular) · [Star it on GitHub](https://github.com/Pairlens/fast-financial-charts)

```bash
npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-angular
```

The first package is the chart and knows nothing of Angular. This one is the component around it, a few kB.

```ts
import { Component, effect, input, viewChild } from '@angular/core'
import { FastFinancialChart } from '@pairlens/fast-financial-charts-angular'
import type { ChartBar } from '@pairlens/fast-financial-charts'

@Component({
  selector: 'app-pair-chart',
  imports: [FastFinancialChart],
  template: `
    <!-- It fills its element, so give that a height. -->
    <fast-financial-chart
      style="height: 420px"
      [series]="[{ id: 'BTC-USD', bars: bars() }]"
      timeframe="1h"
      [indicators]="[{ type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } }]"
    />
  `,
})
export class PairChart {
  readonly bars = input.required<Array<ChartBar>>()
  private readonly view = viewChild(FastFinancialChart)

  constructor() {
    // Trades go straight to the chart: nothing on the page renders for a price.
    effect((onCleanup) => {
      const chart = this.view()?.chart()
      if (chart) onCleanup(listenToTrades('BTC-USD', chart.applyTick))
    })
  }
}
```

`listenToTrades` stands for your own feed. It returns how to stop.

## Inputs and outputs

Every [option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) is an input with the same name. When something you pass changes, the component tells the chart what is different and nothing else.

People draw, scroll and pick tools, so the chart changes four of them too. Bind the ones you want to keep, and leave the others out:

```html
<fast-financial-chart [(drawings)]="drawings" [(activeTool)]="tool" … />
```

`drawings`, `indicators`, `viewport` and `activeTool` go both ways.

| Output | What it tells |
| --- | --- |
| `(ready)` | The [`Chart`](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#the-chart) itself, once |
| `(chartClick)`, `(chartDblClick)`, `(chartContextMenu)` | A press, with the bar and the price under it |
| `(requestTextInput)` | A text was placed or double-clicked: ask for its words |
| `(visibleTimeRangeChange)`, `(sizeChange)` | What is on screen now |
| `(crosshairMove)`, `(hudUpdate)` | Every move of the pointer. To show a price, use `*chartHud` below |
| `(chartEvent)` | [Everything the chart tells](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#event-system) |

`chart` on the component is a signal with the `Chart`, for prices and everything it can be asked. It is `undefined` until the chart is on the page and after it has gone, so an `effect` that reads it starts and stops with the chart.

## Your own things on top

Components inside the chart can ask it:

```ts
import { Component, computed } from '@angular/core'
import { injectChart, injectChartState } from '@pairlens/fast-financial-charts-angular'

@Component({
  selector: 'app-toolbar',
  template: `
    <button [attr.aria-pressed]="isDrawing()" (click)="draw()">Trend line</button>
  `,
})
export class Toolbar {
  private readonly chart = injectChart()
  private readonly state = injectChartState()
  protected readonly isDrawing = computed(() => this.state()?.activeTool === 'line')

  protected draw(): void {
    this.chart()?.setOptions({ activeTool: 'line' })
  }
}
```

Three templates have a place of their own. Import `ChartHud`, `ChartTopBar` and `ChartContextMenu` for them:

```html
<fast-financial-chart [series]="series()" timeframe="1h">
  <app-toolbar />

  <p *chartHud="let hud">{{ hud.hoveredBar?.close }}</p>

  <app-menu *chartContextMenu="let at; close as close" [bar]="at.nearestBar" (done)="close()" />
</fast-financial-chart>
```

| Template | What it is |
| --- | --- |
| `*chartHud="let hud"` | What is under the pointer, in the top right corner of the plot |
| `*chartTopBar="let state"` | In the top left corner, with what the chart shows |
| `*chartContextMenu="let at; close as close"` | Where somebody right-clicked. A press elsewhere and Escape close it |

| Function | Answers with a signal of |
| --- | --- |
| `injectChart()` | The `Chart` |
| `injectChartState(chart?)` | What the chart shows: window, indicators, drawings, tool, undo |
| `injectChartHud(chart?)` | The candle, drawing or custom bar under the pointer |

All three are `undefined` until the chart is there. Outside the chart, pass the `chart` signal of the component. A `computed` of one part of the state keeps still while somebody scrolls.

## The worker for the indicators

The chart computes its indicators in a Web Worker. The Angular CLI only builds the workers that are files of your app, so give it one. It is a single line:

```ts
// src/app/chart.worker.ts
import '@pairlens/fast-financial-charts/worker'
```

```ts
protected readonly performance = {
  indicatorWorker: () =>
    new Worker(new URL('./chart.worker', import.meta.url), { type: 'module' }),
}
```

```html
<fast-financial-chart [performance]="performance" … />
```

All charts of the page share it. Without it everything works too, and the page computes the indicators itself.

## Server rendering

The component renders an empty box of the right size on the server, and hydrates. The chart is made when the page is in the browser. Nothing has to be wrapped in `@defer`.

## zone.js

Without zone.js, which is how new apps start, Angular only looks at what has changed. With it, the chart runs outside of the zone, so moving over a chart checks nothing by itself. What you show under the pointer does, once per frame, as any signal does there: components with `OnPush` are left out of that.

## Depth chart

```html
<fast-financial-depth-chart style="height: 240px" [data]="{ bids: bids(), asks: asks() }" />
```

It is `DepthChart`, from the same package. `(levelHover)` tells the levels under the pointer.
