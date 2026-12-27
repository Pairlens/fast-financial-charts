# Fast Financial Charts

**A WebGL2 financial charting library for the web.** Candlesticks, 91 built-in indicators, 42 drawing tools, multi-pane layouts, live tick streaming, and an AI control surface. In plain TypeScript, React, Svelte, Solid, Vue or Angular. Free and MIT licensed.

<a href="https://pairlens.finance/charts#play"><img src="docs/assets/open-demo.svg" alt="Open the live demo" height="40" /></a>&nbsp;
<a href="https://pairlens.finance/charts#style"><img src="docs/assets/open-style.svg" alt="Customize the look" height="40" /></a>

[API guide](docs/API.md) · [React](packages/react) · [Svelte](packages/svelte) · [Solid](packages/solid) · [Vue](packages/vue) · [Angular](packages/angular) · [Indicators](INDICATORS.md) · [Changelog](CHANGELOG.md) · [Pairlens terminal](https://github.com/Pairlens/trading-terminal)

[![npm version](https://img.shields.io/npm/v/%40pairlens%2Ffast-financial-charts?label=npm&style=flat-square&labelColor=14110d&color=ddb049)](https://www.npmjs.com/package/@pairlens/fast-financial-charts)
[![npm downloads](https://img.shields.io/npm/dm/%40pairlens%2Ffast-financial-charts?label=downloads&style=flat-square&labelColor=14110d&color=ddb049)](https://www.npmjs.com/package/@pairlens/fast-financial-charts)
[![MIT license](https://img.shields.io/npm/l/%40pairlens%2Ffast-financial-charts?label=license&style=flat-square&labelColor=14110d&color=ddb049)](./LICENSE)

<a href="https://pairlens.finance/charts#play"><img src="docs/assets/hero.png" alt="Can I put your charts in my app? Take them. The library drawing a made-up BTC-USD market, with an EMA, a trend line, a price level, a Fibonacci retracement, an RSI pane and the drawing tools" width="100%" /></a>

The [live demo](https://pairlens.finance/charts#play) is this package streaming ticks in your browser. Pick a tool and draw on it.

`@pairlens/fast-financial-charts` is the chart engine behind the [Pairlens](https://github.com/Pairlens/trading-terminal) trading terminal. It is not a demo extracted from an app: the exact package published here renders live exchange feeds in production, every day, at tick rate. It was built to stand next to commercial charting SDKs and hold its own.

Reasons you might pick it over the alternatives:

- **You get a lot of chart.** [91 technical indicators](./INDICATORS.md) out of the box, sixteen chart types, 42 trader drawing tools with magnet snapping, price lines and buy/sell markers, multi-pane layouts with resizable separators, log/percent/indexed price scales, localization, and touch support. Most libraries make you build or buy half of this.
- **It is fast where it matters.** The main series renders as WebGL2 geometry, live ticks go straight to the chart without a render of your framework, and indicators compute in a Web Worker off the main thread. Pan and zoom are single uniform updates on the GPU. It stays smooth with large histories and high-frequency feeds.
- **It fits what you build with.** The core is plain TypeScript with no dependencies. React, Svelte, Solid, Vue and Angular each have a package of their own that works the way that framework does: hooks, `bind:` and snippets, stores, `v-model` and slots, signals.
- **It is headless.** The engine owns the canvases and the hot path; your app owns every pixel of UI chrome (toolbars, HUDs, context menus, modals) through events and components of your own. No CSS framework dependency, no styles to fight. It drops into ShadCN, Tailwind, or whatever your design system is.
- **An AI can drive it.** A deterministic, MCP-compatible schema exposes 53 tools (add indicators, draw, navigate, read data back, take screenshots), so an agent or your automation can operate the chart the same way a user does.
- **No licensing drama.** MIT, for real. No license tiers, no watermark, no attribution requirement, no "contact sales" features, no repo you can read but not ship. Fork it, extend it, sell with it.

<a href="https://pairlens.finance/charts#style"><img src="docs/assets/look.webp" alt="Will it match my app? It has no look. The same market drawn three times: a black line on paper, candles on pink, and hollow green candles on a 1983 computer" width="100%" /></a>

The library draws the chart and ships no CSS at all. The frame, the buttons and every color are yours. These three show the same market, and you can [dress one up yourself](https://pairlens.finance/charts#style).

## Installation

| You build with | Install |
| --- | --- |
| TypeScript or JavaScript | `npm i @pairlens/fast-financial-charts` |
| React 19 | `npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-react` |
| Svelte 5 | `npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-svelte` |
| Solid 2 | `npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-solid` |
| Vue 3.5 | `npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-vue` |
| Angular 21 and 22 | `npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-angular` |

`bun add`, `pnpm add` and `yarn add` work the same way. The packages have the same version and come out together.

They are ready to use: ES modules with type declarations, no loader and no bundler configuration (Angular's own builder wants [one line for the worker](packages/angular#the-worker-for-the-indicators)). Coming from 2.x, where React was part of this package? The [upgrade guide](docs/UPGRADE-3.0.md) is short.

## Quick start

The same chart in each of them: candles with an EMA over them and an RSI in a pane below, and trades that move the last candle. `bars` is a list of `{ ts, open, high, low, close, volume }`, with `ts` in milliseconds. `listenToTrades` stands for your own feed: it calls the chart for every trade and returns how to stop that.

### TypeScript

```ts
import { createChart } from '@pairlens/fast-financial-charts'

// The chart fills its element, so give that a height.
const chart = createChart(document.querySelector('#chart')!, {
  series: [{ id: 'BTC-USD', bars }],
  timeframe: '1h',
  indicators: [
    { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
    { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
  ],
})

const stop = listenToTrades('BTC-USD', chart.applyTick)

chart.setOptions({ chartType: 'line' }) // any option, at any time

// When the page moves on:
stop()
chart.destroy()
```

<details>
<summary><strong>React</strong></summary>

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
      style={{ height: 420 }}
      series={[{ id: 'BTC-USD', bars }]}
      timeframe="1h"
      indicators={[
        { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
        { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
      ]}
    />
  )
}
```

[More about React](packages/react): hooks, overlays, server rendering.

</details>

<details>
<summary><strong>Svelte</strong></summary>

```svelte
<script lang="ts">
  import { FastFinancialChart } from '@pairlens/fast-financial-charts-svelte'
  import type { Chart, ChartBar } from '@pairlens/fast-financial-charts'

  let { bars }: { bars: Array<ChartBar> } = $props()
  let chart = $state.raw<Chart | null>(null)

  // Trades go straight to the chart: nothing on the page runs for a price.
  $effect(() => {
    if (chart) return listenToTrades('BTC-USD', chart.applyTick)
  })
</script>

<FastFinancialChart
  bind:chart
  style="height: 420px"
  series={[{ id: 'BTC-USD', bars }]}
  timeframe="1h"
  indicators={[
    { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
    { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
  ]}
/>
```

[More about Svelte](packages/svelte): what can be bound, snippets, server rendering.

</details>

<details>
<summary><strong>Solid</strong></summary>

```tsx
import { FastFinancialChart } from '@pairlens/fast-financial-charts-solid'
import type { ChartBar } from '@pairlens/fast-financial-charts'

export const PairChart = (props: { bars: Array<ChartBar> }) => (
  <FastFinancialChart
    style={{ height: '420px' }}
    series={[{ id: 'BTC-USD', bars: props.bars }]}
    timeframe="1h"
    indicators={[
      { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
      { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
    ]}
    // Trades go straight to the chart. What this returns is the clean-up.
    onReady={(chart) => listenToTrades('BTC-USD', chart.applyTick)}
  />
)
```

[More about Solid](packages/solid): signals, overlays, server rendering.

</details>

<details>
<summary><strong>Vue</strong></summary>

```vue
<script setup lang="ts">
import { FastFinancialChart } from '@pairlens/fast-financial-charts-vue'
import type { Chart, ChartBar } from '@pairlens/fast-financial-charts'

defineProps<{ bars: Array<ChartBar> }>()

// Trades go straight to the chart: nothing on the page renders for a price.
const listen = (chart: Chart, onCleanup: (stop: () => void) => void) =>
  onCleanup(listenToTrades('BTC-USD', chart.applyTick))
</script>

<template>
  <FastFinancialChart
    style="height: 420px"
    :series="[{ id: 'BTC-USD', bars }]"
    timeframe="1h"
    :indicators="[
      { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
      { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
    ]"
    @ready="listen"
  />
</template>
```

[More about Vue](packages/vue): `v-model`, slots, composables, Nuxt.

</details>

<details>
<summary><strong>Angular</strong></summary>

```ts
import { Component, effect, input, viewChild } from '@angular/core'
import { FastFinancialChart } from '@pairlens/fast-financial-charts-angular'
import type { ChartBar } from '@pairlens/fast-financial-charts'

@Component({
  selector: 'app-pair-chart',
  imports: [FastFinancialChart],
  template: `
    <fast-financial-chart
      style="height: 420px"
      [series]="[{ id: 'BTC-USD', bars: bars() }]"
      timeframe="1h"
      [indicators]="[
        { type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } },
        { type: 'RSI', seriesId: 'BTC-USD', params: { period: 14 } },
      ]"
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

[More about Angular](packages/angular): signals, templates, server rendering, the worker for the indicators.

</details>

Every option of the [API guide](docs/API.md) is a property of the object in plain TypeScript and a prop in the others, with the same name. A small app written in all six is in [`examples`](examples). Something else, such as Lit or Qwik? [A wrapper is about thirty lines](docs/API.md#a-wrapper-for-another-framework).

## Live prices

Prices do not go through props. They go to the chart itself, which is what `createChart` returns and what a wrapper hands you. A trade within the last candle rewrites that one candle on the graphics card:

```ts
chart.applyTick({
  seriesId: 'BTC-USD',
  ts: Date.now(),
  price: 64020.5,
  volume: 0.12,
})

chart.applyTicks(batchOfTicks) // many at once, for busy feeds

chart.appendBar({
  seriesId: 'BTC-USD',
  bar: {
    ts: 1739990400000,
    open: 64000,
    high: 64100,
    low: 63980,
    close: 64020,
    volume: 42,
  },
})
```

## Let an AI drive it

The `/mcp` entry point exposes the whole chart as 53 deterministic, schema-validated tools. Wire it to an agent and it can add indicators, draw, navigate, read values back, and take screenshots, the same way a user does:

```ts
import { createChartMcpAdapter } from '@pairlens/fast-financial-charts/mcp'

const mcp = createChartMcpAdapter(chart)

await mcp.execute('addIndicator', {
  type: 'RSI',
  seriesId: 'BTC-USD',
  params: { period: 14 },
})
```

Agents can also subscribe to chart events (`indicatorComputeComplete`, `drawingsChange`, ...) for reactive workflows. Full tool list in the [API guide](docs/API.md#ai--mcp-integration).

## What's in the box

<a href="docs/API.md"><img src="docs/assets/box.webp" alt="91 indicators built in, 42 drawing tools, 16 chart types, 53 tools for an AI agent, 4 price scale modes and 0 CSS classes to fight" width="100%" /></a>

Everything below is an option of the chart, or something you can ask it. The [API guide](docs/API.md) covers each with code:

| Area                                                                     | Highlights                                                                                                            |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| [Chart types](docs/API.md#chart-types)                                   | 16 GPU-accelerated types: candles, Heikin-Ashi, hollow, bars, line, area, baseline, Renko, Kagi, point & figure, more |
| [Indicators](INDICATORS.md)                                              | 91 built-ins across moving averages, oscillators, bands, trend, volume, volatility; computed in a Web Worker          |
| [Drawing tools](docs/API.md#built-in-drawing-tools)                      | 42 tools: trend lines, channels, Fibonacci, Gann, harmonic patterns, positions, measurement; all undoable             |
| [Multi-pane layouts](docs/API.md#multi-pane-management)                  | N panes with resizable separators and independent price scales                                                        |
| [Price & time scales](docs/API.md#price-scale-modes)                     | Normal, log, percentage, indexed-to-100; full time-scale and crosshair control                                        |
| [Multi-series compare](docs/API.md#multi-series-and-compare-modes)       | Indexed, price, and dual-axis comparison of multiple instruments                                                      |
| [Theming & localization](docs/API.md#theming)                            | Runtime partial theme overrides, light/dark presets, locale-aware axes and formatters                                 |
| [Headless composition](docs/API.md#headless-composition)                 | Your own toolbars, HUDs, and context menus, fed by the chart                                                          |
| [Extensibility](docs/API.md#extensibility-indicators-and-drawings)       | Custom indicators, drawing shapes, series primitives, and custom series types                                         |
| [Depth chart](docs/API.md#entry-points)                                  | The depth of an order book, in 10 kB of its own                                                                       |

A page with a chart loads about 51 kB (brotli) of JavaScript, all 91 indicators and 42 drawing tools included. The formulas of the indicators come with the worker that computes them. [What is in which entry point](docs/API.md#entry-points).

## Documentation

- [API guide](docs/API.md): every option and everything a chart can be asked, with code
- [React](packages/react), [Svelte](packages/svelte), [Solid](packages/solid), [Vue](packages/vue), [Angular](packages/angular): what is special about each
- [Upgrade from 2.x](docs/UPGRADE-3.0.md)
- [Indicator reference](INDICATORS.md): all 91 indicators with parameters and pane types
- [Live demo](https://pairlens.finance/charts): the package running in your browser
- [Changelog](CHANGELOG.md)

## Development

One repository, six packages, one version:

| Folder | Package |
| --- | --- |
| [`packages/core`](packages/core) | `@pairlens/fast-financial-charts` |
| [`packages/react`](packages/react) | `@pairlens/fast-financial-charts-react` |
| [`packages/svelte`](packages/svelte) | `@pairlens/fast-financial-charts-svelte` |
| [`packages/solid`](packages/solid) | `@pairlens/fast-financial-charts-solid` |
| [`packages/vue`](packages/vue) | `@pairlens/fast-financial-charts-vue` |
| [`packages/angular`](packages/angular) | `@pairlens/fast-financial-charts-angular` |

```bash
bun install
bun run build            # the core, then the others against its types
bun run typecheck        # needs a build
bun run test             # the core
bun run test:browser     # every framework in a real Chrome (CHROME=<path> for another one)
bun run lint:package     # publint --strict + are-the-types-wrong
bun run smoke            # pack, install somewhere else, use it with Node, Vite, esbuild and TypeScript 5, 6 and 7
```

To see one while you work on it: `cd examples/react && bun run dev`. How a release goes out is in [docs/RELEASING.md](docs/RELEASING.md).

## License

<a href="./LICENSE"><img src="docs/assets/please-do.webp" alt="Can I sell what I build with it? Please do." width="100%" /></a>

[MIT](./LICENSE). Free for commercial and non-commercial use, no tiers, no watermark. If it saves you a license fee, a star helps other builders find it.
