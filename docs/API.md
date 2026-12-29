# Fast Financial Charts: API Guide

Every option of a chart and everything it can be asked. For the overview and a quick start, see the [README](../README.md). For the full indicator list with parameters, see [INDICATORS.md](../INDICATORS.md). What is special about [React](../packages/react), [Svelte](../packages/svelte), [Solid](../packages/solid), [Vue](../packages/vue) and [Angular](../packages/angular) is in the README of each package. Coming from 2.x: [upgrade guide](UPGRADE-3.0.md).

- [The chart](#the-chart)
- [Packages](#packages)
- [Entry points](#entry-points)
- [Chart types](#chart-types)
- [Price scale modes](#price-scale-modes)
- [Time scale configuration](#time-scale-configuration)
- [Crosshair modes](#crosshair-modes)
- [Watermark](#watermark)
- [Series annotations](#series-annotations)
- [Multi-series and compare modes](#multi-series-and-compare-modes)
- [Multi-pane management](#multi-pane-management)
- [Built-in indicators](#built-in-indicators-91)
- [Built-in drawing tools](#built-in-drawing-tools)
- [Interaction model](#interaction-model)
- [Theming](#theming)
- [Localization](#localization)
- [Headless composition](#headless-composition)
- [What the chart changes too](#what-the-chart-changes-too)
- [Extensibility: indicators and drawings](#extensibility-indicators-and-drawings)
- [Coordinate conversion APIs](#coordinate-conversion-apis)
- [Data read-back APIs](#data-read-back-apis)
- [AI / MCP integration](#ai--mcp-integration)
- [A wrapper for another framework](#a-wrapper-for-another-framework)
- [Performance recommendations](#performance-recommendations)
- [Architecture](#architecture)
- [Rendering model](#rendering-model)
- [Performance design decisions](#performance-design-decisions)
- [Current scope](#current-scope)

## The chart

```ts
import { createChart } from '@pairlens/fast-financial-charts'
import type { ChartOptions } from '@pairlens/fast-financial-charts'

const options: ChartOptions = {
  series: [{ id: 'BTC-USD', bars }],
  timeframe: '1h',
}
const chart = createChart(element, options)
```

`series` and `timeframe` are required, everything else has a default. The chart fills its element and follows its size, so give that a height. Without WebGL2 `createChart` throws and leaves the element as it was.

What comes back is the `Chart`. A wrapper hands you the same object.

| | |
| --- | --- |
| `setOptions(some)` | Changes the options you give and leaves the others as they are. One that is `undefined` goes back to its default |
| `sync(options)` | For a component around a chart: takes all of its options, as often as it renders, and changes only what is new in them |
| `applyTick`, `applyTicks`, `appendBar` | Prices as they come in |
| `state` | What the chart shows: window, indicators, drawings, tool. `state.get()` and `state.subscribe(listener)` |
| `hud` | What is under the pointer, new at most once per frame. `hud.get()` and `hud.subscribe(listener)` |
| `subscribe(listener)` | Every event, as it happens |
| `destroy()` | Takes the chart off the page and gives everything back |

The rest is below. All of them can be taken out of the chart (`const { applyTick } = chart`), and called when it is gone: they do nothing then.

**In React, Svelte, Solid, Vue and Angular every option is a prop with the same name.** Where this guide says `chart.setOptions({ chartType: 'line' })`, write `chartType="line"`. The callbacks are events in Vue and outputs in Angular, see their pages.

`plugins` is the one option that is read once, when the chart is made. For an indicator that comes later there is `chart.registerIndicatorDefinition()`.

### Which bars it takes

A series with the list of bars the chart already has is left alone, so everything that came in with `applyTick` stays. Another array, or the same one with more or fewer bars in it, is new data and replaces what is there.

## Packages

| Package | What is in it | Needs |
| --- | --- | --- |
| `@pairlens/fast-financial-charts` | The chart | Nothing |
| `@pairlens/fast-financial-charts-react` | React components and hooks | React 19 |
| `@pairlens/fast-financial-charts-svelte` | Svelte components | Svelte 5.40 |
| `@pairlens/fast-financial-charts-solid` | Solid components | Solid 2 |
| `@pairlens/fast-financial-charts-vue` | Vue components and composables | Vue 3.5 |
| `@pairlens/fast-financial-charts-angular` | Angular components | Angular 21 |

They have the same version and come out together. The others are a few kB of glue and ask you to install the first one next to them, so a page has one copy of the chart and one of its types.

All of them are ES modules (ES2022) with type declarations. Bundlers need no configuration. Node 20.19 and newer can also `require()` them. They run in any browser with WebGL2.

Indicators are computed in a Web Worker, which bundlers that know `new Worker(new URL(…, import.meta.url))` split off by themselves: Vite, webpack, Turbopack, Rspack, Parcel. Where the worker cannot start, because of a content policy for example, the page computes them itself. A policy that allows the worker has `worker-src 'self'`.

Vite 7 and older lose the worker while you develop, because they move packages into one file first. The indicators work anyway, on the page. To have the worker there too, add `optimizeDeps: { exclude: ['@pairlens/fast-financial-charts'] }` to `vite.config`. Vite 8 needs nothing, and a build is right with every version.

Some builders only make workers of files of your app and not of packages, the Angular CLI for one. Give those a file with this one line, and tell the chart how to start it:

```ts
// chart.worker.ts
import '@pairlens/fast-financial-charts/worker'
```

```ts
performance: {
  indicatorWorker: () =>
    new Worker(new URL('./chart.worker', import.meta.url), { type: 'module' }),
}
```

It is called once for all charts of a page, and read when a chart is made. `indicatorWorker: false` computes on the page and starts no worker.

Every release is packed, installed into apps outside this repository, and used there with Node, Vite, esbuild and TypeScript 5, 6 and 7. [`publint --strict`](https://publint.dev) and [`are-the-types-wrong`](https://arethetypeswrong.github.io) pass clean.

## Entry points

| `@pairlens/fast-financial-charts` | What is in it |
| --- | --- |
| (nothing after it) | `createChart`, the themes, every type |
| `/types` | Only the types |
| `/depth-chart` | `createDepthChart`: the depth of an order book, 10 kB |
| `/indicators` | The formulas and looks of the built-in indicators, for computing them yourself |
| `/drawings` | The shapes of the drawing tools |
| `/theme` | Working with themes: resolve, merge, presets |
| `/mcp` | The 53 tools for an AI agent |
| `/worker` | What a [worker file of your own](#packages) imports |

A page with a chart loads about 62 kB (brotli), all indicators and drawing tools included. The formulas are not in there: they come with the worker. The others are only loaded when you import them.

## Chart Types

Sixteen chart types, all GPU-accelerated:

| Type            | Rendering                     | Description                                                             |
| --------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `candles`       | WebGL2 instanced              | Standard OHLC candlestick                                               |
| `heikinAshi`    | WebGL2 instanced              | Smoothed Heikin-Ashi candles                                            |
| `hollowCandles` | WebGL2 instanced              | Up bodies drawn as border-only outlines, down bodies filled             |
| `bar`           | WebGL2 instanced              | Western OHLC bars (vertical wick + open/close ticks)                    |
| `highLow`       | WebGL2 instanced              | One body per bar spanning high to low, colored against the prior close  |
| `line`          | WebGL2 thick line             | Close-price line, Catmull-Rom smoothed                                  |
| `stepLine`      | WebGL2 thick line             | Each close held flat until the next bar                                 |
| `area`          | WebGL2 thick line + gradient  | Filled area under close-price line                                      |
| `hlcArea`       | WebGL2 thick lines + band     | High, low and close lines with a translucent high-low band              |
| `baseline`      | Canvas2D clipped              | Two-tone area split at `baselineConfig.baseValue`, or mid-plot          |
| `histogram`     | WebGL2 instanced              | Vertical bars from configurable base level                              |
| `column`        | WebGL2 instanced              | Body from the base level to close, colored against the prior close      |
| `renko`         | Price transform → candle path | Fixed-size bricks stacked by close moves, ATR(14) brick by default      |
| `lineBreak`     | Price transform → candle path | Break lines, 3-line break by default                                    |
| `kagi`          | Price transform → candle path | Reversal-driven segments, ATR(14) reversal by default                   |
| `pointFigure`   | Price transform → candle path | X/O columns, 1% box with a 3-box reversal by default                    |

The last four are time-independent: they transform OHLC candles into synthetic
bricks, lines, segments or columns, then render through the candle instance
path. The transforms are pure functions with classic defaults, so no
configuration is required to get a conventional chart.
`transformBarsForChartType(bars, 'renko')` gives you the same bars.

## Price Scale Modes

Four price scale modes for different analysis contexts:

```ts
chart.setOptions({ priceScaleMode: 'percentage' })
```

| Mode           | Description                                                           |
| -------------- | --------------------------------------------------------------------- |
| `normal`       | Linear price scale (default)                                          |
| `logarithmic`  | Log scale for assets with wide price ranges (BTC, high-growth stocks) |
| `percentage`   | Percentage change from first visible bar's close                      |
| `indexedTo100` | Normalized to 100 at first visible bar                                |

Additional price scale configuration:

```ts
chart.setOptions({
  priceScale: {
    mode: 'logarithmic',
    inverted: false,
    scaleMargins: { top: 0.1, bottom: 0.1 },
    borderVisible: true,
    ticksVisible: true,
  },
})
```

## Time Scale Configuration

```ts
chart.setOptions({
  timeScale: {
    rightOffset: 5, // empty bars after last data point, where the chart rests
    barSpacing: 8, // pixels per bar
    minBarSpacing: 2,
    maxBarSpacing: 32,
    fixLeftEdge: true, // prevent scrolling past first bar
    fixRightEdge: false,
    shiftVisibleRangeOnNewBar: true, // move along while the last bar is on screen
  },
})
```

### The time to come

The axis goes on after the last bar. Panning there leaves at least two bars in view, unless `fixRightEdge` is set, and zooming never opens more of it than there is already.

Every empty slot stands for a bar that has not happened yet, so drawings can end there, the crosshair reads its time and the axis labels it. Bars that come at an even pace go on at that pace. When a week of history is loaded, the last seven days repeat, which keeps the nights and the weekends of a stock out of the axis. A public holiday is not known in advance.

A moment between two bars is in the bar that opened before it: 13:25 is on the 13:00 candle of an hourly chart.

## Crosshair Modes

```ts
chart.setOptions({
  crosshairConfig: {
    mode: 'magnet', // 'normal' | 'magnet' | 'hidden'
    vertLine: { color: '#ffffff33', width: 1, style: 'dashed', visible: true },
    horzLine: {
      color: '#ffffff33',
      width: 1,
      style: 'dotted',
      labelVisible: true,
    },
  },
})
```

- **normal**: free-moving crosshair follows pointer.
- **magnet**: horizontal line snaps to nearest bar's close price.
- **hidden**: crosshair disabled.

## Watermark

```ts
chart.setOptions({
  watermark: {
    text: 'BTC/USD',
    color: '#ffffff11',
    fontSize: 48,
    horzAlign: 'center',
    vertAlign: 'center',
  },
})
```

## Series Annotations

### Price lines

Horizontal lines bound to a series at specific prices:

```ts
const series = [{
  id: 'BTC-USD',
  bars: [...],
  priceLines: [
    { price: 65000, color: '#22c55e', lineStyle: 'dashed', title: 'Resistance' },
    { price: 58000, color: '#ef4444', lineStyle: 'solid', title: 'Support' },
  ],
}]
```

### Series markers

Visual annotations on specific bars for buy/sell signals, pattern detection:

```ts
const series = [{
  id: 'BTC-USD',
  bars: [...],
  markers: [
    { time: 1700000000000, position: 'belowBar', shape: 'arrowUp', color: '#22c55e', text: 'Buy' },
    { time: 1700100000000, position: 'aboveBar', shape: 'arrowDown', color: '#ef4444', text: 'Sell' },
  ],
}]
```

Shapes: `circle`, `square`, `arrowUp`, `arrowDown`. Positions: `aboveBar`, `belowBar`, `inBar`.

## Multi-Series and Compare Modes

`series[]` supports multiple instruments in one chart.

Available compare modes:

- `indexed` (default): baseline normalization for relative comparison.
- `price`: raw price scale.
- `dual-axis`: independent ranges (minimal V1.2 implementation).

Rules:

- Single-series `candles`/`heikinAshi` stays candle-rendered even if compare mode is `indexed`.
- Multi-series timestamp alignment uses primary-series time mapping.

## Multi-Pane Management

N-pane system with resizable separators and independent price scales per pane:

```ts
chart.setOptions({
  panes: [
    { id: 'rsi-pane', stretchFactor: 1, minHeight: 80, label: 'RSI' },
    { id: 'volume-pane', stretchFactor: 1, minHeight: 60, label: 'Volume' },
  ],
  indicators: [
    {
      type: 'RSI',
      seriesId: 'BTC-USD',
      params: { period: 14 },
      pane: 'rsi-pane',
    },
    { type: 'Volume', seriesId: 'BTC-USD', pane: 'volume-pane' },
  ],
})
```

Programmatic pane management:

```ts
chart.addPane({ stretchFactor: 1, minHeight: 60, label: 'Custom' })
chart.removePane('rsi-pane')
chart.swapPanes('rsi-pane', 'volume-pane')

// In CSS pixels: the chart with its axes, and all panes below it.
const { mainHeight, indicatorHeight } = chart.getPaneLayout()
```

Heights are computed via stretch factors (responsive to container resize). Dragging a separator adjusts adjacent pane stretch factors. Legacy `'separate'` pane behavior continues to work unchanged.

## Built-in Indicators (91)

91 built-in technical indicators covering the major TradingView Advanced Charts categories. See [INDICATORS.md](../INDICATORS.md) for the full list with parameters, pane types, and implementation details.

| Category               | Count | Examples                                                                                                                                  |
| ---------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Moving Averages        | 17    | EMA, SMA, WMA, DEMA, TEMA, VWAP, HMA, VWMA, ALMA, KAMA, SMMA, LSMA, McGinley Dynamic, Guppy MMA, Hamming                                  |
| Oscillators & Momentum | 35    | RSI, MACD, Stochastic, StochRSI, Williams %R, CCI, MFI, ADX, TRIX, Fisher Transform, Connors RSI, TSI, Price Oscillator, Rank Correlation |
| Bands & Channels       | 5     | Bollinger Bands, Donchian Channels, Keltner Channels, Envelopes, Price Channel                                                            |
| Trend                  | 10    | SuperTrend, Ichimoku Cloud, Parabolic SAR, Williams Alligator, Zig Zag, Chande Kroll Stop, MA Cross, EMA Cross                            |
| Volume                 | 10    | Volume, OBV, A/D, CMF, Chaikin Oscillator, Klinger, PVT, Ease of Movement, Volume Oscillator, Net Volume                                  |
| Volatility             | 7     | ATR, BB Width, Historical Volatility, Pivot Points, Standard Deviation, Chaikin Volatility, 52 Week High/Low                              |
| Statistical            | 7     | Average Price, Median Price, Typical Price, Linear Regression Curve/Slope, ASI, Majority Rule                                             |

All built-in indicators compute in one Web Worker that the charts of a page share, and render via Canvas2D presenters that go through the bars on screen only. The page and the worker remember what they told each other, so a live tick sends one bar and gets the changed values back, however long the history is.

## Built-in Drawing Tools

42 tools, plus `select` for the select-and-pan mode. Every drawing carries its
own `color`, `lineWidth`, `lineStyle`, `visible` and `locked` state, a `label`
that names it, and `behindSeries` for one behind the candles. Editing is undoable
across all of them.

```ts
chart.setOptions({ activeTool: 'fibonacci' })
```

### Making one

Every tool works the same. A click for each point, and the drawing is already
there on the way to the next one. Pressing, pulling and letting go does two points
in one go.

| | |
| --- | --- |
| **Shift** | Straight on from the point before: level, upright or halfway |
| **Alt** | Lets go of the magnet for as long as it is held |
| **Enter** | Ends one of as many points as you want (`polyline`, `elliott-wave`). A click on the last point does too, and a click on the first one closes a polyline |
| **Backspace** | Takes the last point back |
| **Escape** | Drops the points, then puts the tool away, then lets go of the selection |

With `interaction.drawingSnap` a point goes to the open, high, low or close of its
bar when the pointer is within 16 pixels of it. What is drawn by hand ignores it.

A drawing becomes one of your `drawings` when it is finished, and
`onDrawingsChange` tells you once. With `interaction.drawingToolMode: 'single-use'`
the tool goes away then and the new drawing is selected. With `'sticky'` it stays
for the next one.

### Lines

| Tool          | Description                                                              |
| ------------- | ------------------------------------------------------------------------ |
| `line`        | Trend line with optional `extend: 'left' \| 'right' \| 'both' \| 'none'` |
| `ray`         | Line extending forward from its origin                                   |
| `xline`       | Line extending in both directions                                        |
| `hline`       | Horizontal price level                                                   |
| `hray`        | Horizontal ray from a point forward                                      |
| `vline`       | Vertical time marker                                                     |
| `crossline`   | Horizontal and vertical crosshair through one point                      |
| `info-line`   | Trend line labelled with ΔPrice, % change and bar count                  |
| `trend-angle` | Trend line labelled with its angle from horizontal                       |
| `arrow`       | Directional arrow between two points                                     |

### Channels and curves

| Tool        | Points | Description                                                                    |
| ----------- | ------ | ------------------------------------------------------------------------------ |
| `channel`   | 3      | Baseline plus a third point that offsets the parallel line. Takes `extend` too |
| `pitchfork` | 3      | Andrews pitchfork                                                              |
| `polyline`  | any    | Connected segments. Enter ends it                                              |
| `arc`       | 3      | Quadratic curve with the middle point as the control handle                    |

### Shapes

| Tool                | Description                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `rectangle`         | Price/time box                                                                                                      |
| `rotated-rectangle` | One edge from two points, a third setting the perpendicular width, so it rotates off the axes                       |
| `circle`            | Circle from a center point and an edge point                                                                        |
| `ellipse`           | Ellipse filling the box between two corners                                                                         |
| `path`              | Preset shape (triangle, diamond, star, hexagon, pentagon, cross, heart, flag, checkmark, xmark) or your own SVG `d` |

### Annotations

| Tool          | Description                                          |
| ------------- | ---------------------------------------------------- |
| `text`        | Text annotation (position, content, color, fontSize) |
| `callout`     | Text in a bubble with a leader line to a price       |
| `brush`       | Freehand stroke                                      |
| `highlighter` | Translucent freehand stroke                          |

### Fibonacci and Gann

| Tool            | Points | Description                                    |
| --------------- | ------ | ---------------------------------------------- |
| `fibonacci`     | 2      | Retracement. Level 0 is where the move ended   |
| `fib-extension` | 3      | Fibonacci extension                            |
| `fib-channel`   | 3      | Fibonacci levels parallel to a trend           |
| `fib-time-zone` | 2      | Fibonacci intervals along the time axis        |
| `fib-wedge`     | 3      | Arcs at Fibonacci ratios of a wedge's radius   |
| `gann-fan`      | 2      | Labelled ratio rays with the 1/1 emphasized    |
| `gann-box`      | 2      | Gann box with price and time subdivisions      |

### Patterns

| Tool               | Points | Description                            |
| ------------------ | ------ | -------------------------------------- |
| `triangle-pattern` | 3      | Three-leg triangle pattern             |
| `abcd-pattern`     | 4      | ABCD harmonic pattern                  |
| `xabcd-pattern`    | 5      | XABCD harmonic pattern                 |
| `head-shoulders`   | 7      | Head and shoulders with both shoulders |
| `elliott-wave`     | any    | Wave count from its start. Enter ends  |

### Projection and measurement

| Tool               | Description                                                           |
| ------------------ | --------------------------------------------------------------------- |
| `long-position`    | Entry, target and `stop`, with what is won for what is lost           |
| `short-position`   | The same the other way round                                          |
| `forecast`         | Base range with entry and target projections extending right          |
| `anchored-vwap`    | VWAP computed forward from the bar you anchor it to, on typical price |
| `measure`          | Ad-hoc ΔPrice and % between two points                                |
| `date-range`       | Span across the time axis                                             |
| `price-date-range` | Span across both axes at once                                         |

`fibonacci` has `zeroAt: 'end'` when it is new. Without it level 0 is at the first
point, which is how drawings of 3.0 and older were counted, so those keep their
numbers. `elliott-wave` has `hasStart` for the same reason. Its lines go on to the
edge of the plot, `extend: 'none'` ends them at the second point.

Prices in a drawing go through `localization.priceFormatter`. Its words, such as
bars and "3h 15m", are English until `localization.drawingWords` has your own:

```ts
chart.setOptions({
  localization: {
    drawingWords: { bars: (count) => `${count} velas`, target: 'Objetivo' },
  },
})
```

Custom tools register through `DrawingShapeDefinition` and get the same
hit-testing, editing and persistence as the built-ins.

### In front, and behind the candles

The order of `drawings` is the order they are painted in, the last one in front.
One with `behindSeries` has its lines behind the candles. Its words and its prices
stay in front, where they can be read. The candles count as one step, so a list of
layers has a row for them.

| Command | |
| --- | --- |
| `arrangeDrawings {behind, inFront}` | All of them in a new order, each list from the back to the front |
| `stepDrawing {id, to}` | One of them: `'front'`, `'back'`, `'forward'`, `'backward'` |
| `previewArrangement {behind, inFront}` | Shows an order nobody has chosen yet, while a row is dragged. `null` ends it |
| `highlightDrawing {id}` | Shows one as if the pointer was on it, for the row under the pointer |

`arrangeDrawings`, `layersOf` and `stepDrawing` from `/drawings` do the same to a
list of your own.

### Your own bar beside a drawing

The chart has no buttons, but it knows where they fit.

```ts
chart.setOptions({
  onEvent: ({ type, payload }) => {
    if (type !== 'drawingPlaceChange') return
    // Null when nothing is selected. `isHeld` while somebody moves it.
    if (!payload || payload.isHeld) return hideBar()
    const { result } = chart.executeCommand({
      type: 'findDrawingRoom',
      payload: { id: payload.drawingId, width: 420, height: 40 },
    })
    const room = result as DrawingRoom | null
    if (room) showBarAt(room.x, room.y)
  },
})
```

| Event | When |
| --- | --- |
| `drawingPlacing` | A tool is in hand and the pointer moves: which point comes next (`placed` of `needed`), where, and which price the magnet holds on to. `null` when it is put away |
| `drawingPlaceChange` | The selected drawing is somewhere else: its `box`, where its `words` are, and whether somebody has hold of it |
| `drawingWordsRequest` | A text was placed (`isNew`), or something with words was double-clicked |

To let people write on the chart itself, put a field at `words` and send
`writeInDrawing {id}`: the chart leaves the words out until you send
`writeInDrawing {id: null}`.

`drawingMarks: { [id]: 'bell' }` puts a small sign on a drawing. It says something
only your app knows, such as an alert on that line.

### Without a pointer

| Command | |
| --- | --- |
| `aimDrawing {x, y}` | Where the next point would go. `null` when it is nowhere |
| `placeDrawingPoint {x, y}` | Puts it there |
| `takeBackDrawingPoint`, `finishDrawing`, `dropDrawing` | Backspace, Enter and Escape |
| `selectDrawing {id}`, `duplicateDrawing {id}` | Selects one, or a copy of it |
| `previewDrawing` | Shows a drawing that is not there, or none with `null` |
| `showPartDrawn {id, share}` | Shows a drawing or an indicator as if it was still being drawn |

`createDrawing(tool, points, changes)` from `/drawings` makes the drawing somebody
would have made with a click on each point:

```ts
import { createDrawing } from '@pairlens/fast-financial-charts/drawings'

const level = createDrawing('hline', [{ ts: Date.now(), price: 65_000 }], {
  label: 'Support',
})
chart.executeCommand({ type: 'previewDrawing', payload: level })
```

### Drawing something while somebody looks

When it is your page that draws, or an AI that lives in it, a line that is suddenly
there tells nobody where it came from. `showPartDrawn` shows a drawing or an
indicator as far as you say, from 0 for nothing to 1 for all of it: its name first,
if it has one, then its lines and their shading, then the rest of the words, letter
by letter. The answer says where the pen is, in pixels from the top left of the chart,
so something of yours can hold it:

```ts
const take = 900
const start = performance.now()
chart.executeCommand({
  type: 'showPartDrawn',
  payload: { id: level.id, share: 0 },
})
chart.executeCommand({ type: 'addDrawing', payload: level })

const next = (now: number) => {
  const share = Math.min(1, (now - start) / take)
  const { result } = chart.executeCommand({
    type: 'showPartDrawn',
    payload: { id: level.id, share },
  })
  const { pen } = result as { pen: { x: number; y: number } | null }
  if (pen) hand.style.translate = `${pen.x}px ${pen.y}px`
  if (share < 1) requestAnimationFrame(next)
}
requestAnimationFrame(next)
```

The share can be set before the thing itself is there, so nobody sees it whole
first. An indicator has values a moment after it is added: wait for
`indicatorComputeComplete`. Only the picture knows of it. The drawing is one of your
`drawings` from the start, and a screenshot shows all of it. Always end with 1.

## Interaction Model

The viewport is continuous: `startIndex` and `endIndex` are fractional, so every gesture below moves the chart by exactly the amount of input and the bar under the cursor stays under the cursor. Zooming in by eight notches and out by eight lands back on the same view.

### Mouse and trackpad

- **Scroll wheel**: zoom the time axis about the cursor. One mouse notch is a 10% step; a trackpad tick is proportional to its delta, so a two-finger scroll tracks the fingers instead of jumping a notch per event.
- **Two-finger horizontal swipe** or **Shift + wheel**: pan.
- **Trackpad pinch**: zoom the time axis about the fingers. Browsers deliver a pinch as a Ctrl + wheel event; Ctrl + a mouse notch is the same 10% step.
- **Wheel over the price axis**, or **Alt/Option + wheel** (Cmd + wheel also works): zoom the price axis about the price under the cursor. This switches the price scale to manual until it is reset.
- **Drag**: pan, with inertial deceleration after release.
- **Drag on the time axis**: zoom the time axis, anchored at the right edge. Left zooms out, right zooms in.
- **Drag on the price axis**: zoom the price axis independently.
- **Double-click on the time axis**: reset the zoom to `defaultViewport` at the latest bar.
- **Double-click on the price axis**: reset the price scale to auto-fit.
- **Double-click on the chart area**: scroll to the latest bar.
- **Keyboard shortcuts**: undo/redo, lock (`L`), hide (`H`), fit, delete, escape, a drawing to the front (`]`), to the back (`[`) or one step (Alt with the arrows up and down). With several charts on a page they go to the one the pointer was on last.

Wheel zoom glides: each event moves a target and a `requestAnimationFrame` loop eases the displayed span toward it (time constant 90 ms for discrete notches, 40 ms for a trackpad stream). A burst of notches compounds into one motion that speeds up and settles. Set `handleScale.smoothWheel: false` to snap per event instead.

### Zoom limits

- `performance.viewportMinBars` (default 5) is the fewest bars a gesture can leave on screen.
- `timeScale.maxBarSpacing` is the most pixels per bar (default: half the plot width, so two bars fill it). The stricter of the two wins.
- `timeScale.minBarSpacing` is the fewest pixels per bar (default 0.5), the zoom-out ceiling for gestures. Programmatic viewports (`fitContent`, presets, `setViewport`) are not bounded by it.

### Touch (mobile / tablet)

- **One-finger drag**: pan with inertia.
- **Two-finger pinch**: zoom the time axis about the midpoint between the fingers; moving both fingers pans.
- **With a tool in hand**: a tap for each point, or pull with one finger. Two fingers still zoom and place nothing.
- **Handles** of a drawing are larger where the pointer is a finger.

### Inertial scrolling

After a pan gesture, the chart decelerates using an exponential decay (factor 0.92 per frame via `requestAnimationFrame`) until velocity drops below a twentieth of a bar per frame.

### Granular interaction control

Disable individual gestures without affecting others:

```ts
chart.setOptions({
  interaction: {
    wheelZoom: true,
    dragPan: true,
    handleScroll: {
      mouseWheel: true,
      pressedMouseMove: true,
      horzTouchDrag: true,
    },
    handleScale: {
      mouseWheel: true,
      pinch: true,
      axisPressedMouseMove: true,
      axisDoubleClickReset: true,
      smoothWheel: true,
    },
    kineticScroll: { touch: true, mouse: true },
  },
})
```

### Programmatic navigation

```ts
chart.fitContent()
chart.scrollToPosition(barIndex, true) // animated scroll
```

## Theming

### Partial theme override

Provide partial theme input and override only what you need:

```ts
chart.setOptions({
  theme: {
    background: '#090b10',
    axisText: '#9aa4b2',
    hudBg: 'rgba(5, 8, 13, 0.88)',
    hudText: '#e6edf7',
    fontFamilyMono: 'IBM Plex Mono, ui-monospace, monospace',
    fontSizeAxis: 11,
    fontSizeHud: 12,
    layout: {
      priceAxisWidth: 74, // px
      timeAxisHeight: 22, // px
      gridRows: 6,
      gridColumns: 8,
    },
    indicator: {
      macd: {
        signal: '#f59e0b',
        histogramUp: '#22c55e',
        histogramDown: '#ef4444',
      },
    },
  },
})
```

Theme updates are supported at runtime and trigger only the relevant overlay/UI redraw paths.

### Labels, grid and panes

All of these are optional. Without them the chart looks the way it did before they existed.

| Field | What it does | Default |
| --- | --- | --- |
| `fontFamilyLabel` | Face of words and dates: the time axis, titles of price lines, marker texts | `fontFamilyMono` |
| `fontSizeLabel` | Their size in CSS pixels | one less than `fontSizeAxis` |
| `drawingUp`, `drawingDown` | The green and red of what a drawing says about money: a target, a stop, a measured move | `upCandle`, `downCandle` |
| `axisLabelText` | Text on the filled tags of the price axis | white on the last price, `axisBackground` on the others |
| `layout.labelHeight` | Height of those tags | `16` |
| `layout.labelRadius` | Corners of the tags on both axes and of the crosshair's | `0` |
| `layout.gridColumns` | `0` leaves out the vertical lines and the line above the time axis | `8` |
| `layout.indicatorTitles` | `false` when your app shows the names of its indicators itself | `true` |
| `layout.indicatorPanes` | `'grow'` gives the panes under the chart more height the more there are: 24% for one and 16% for each more, up to 56%, until somebody drags the divider | `'fixed'`, 28% for all of them |
| `indicator.supertrend.up` | `'line'` draws SuperTrend and Parabolic SAR in the colour of the indicator, on both sides of the price | a colour |

A price line can carry its title as a solid tag next to the axis: `{ price, color, title: 'Entry', titleChip: true }`.

### Theme presets

```ts
import { getThemePreset } from '@pairlens/fast-financial-charts'

chart.setOptions({ theme: getThemePreset('light') }) // or 'dark'
```

## Localization

```ts
chart.setOptions({
  localization: {
    locale: 'de-DE',
    priceFormatter: (price) =>
      price.toLocaleString('de-DE', { minimumFractionDigits: 2 }),
    timeFormatter: (ts) => new Date(ts).toLocaleString('de-DE'),
  },
})
```

`locale` picks the month names on the time axis, and `timeFormatter` formats the
crosshair readout. Axis tick labels come from `timeScale.tickMarkFormatter`,
which gets the timestamp plus the kind of calendar boundary the tick sits on:

```ts
chart.setOptions({
  timeScale: {
    tickMarkFormatter: (ts, tickType) => {
      const date = new Date(ts)
      if (tickType === 'year') return `FY${date.getFullYear()}`
      if (tickType === 'month')
        return date.toLocaleString('en', { month: 'long' })
      if (tickType === 'day') return `${date.getDate()}`
      return date.toLocaleTimeString('en', {
        hour: '2-digit',
        minute: '2-digit',
      })
    },
  },
})
```

Ticks land on calendar boundaries (year, month, day, hour, minute) and each
label says only what changed since the one before it, so an intraday chart reads
`28  04:00  08:00  …` instead of repeating the date on every tick. Labels are
measured before they are drawn and never overlap: when space runs short the more
significant boundary keeps its label and the plainer ones drop out. Custom
labels go through the same measurement, so a wide formatter just yields fewer
ticks.

## Headless composition

The library ships no CSS and draws no buttons. Toolbars, readouts and menus are yours, in whatever your app uses, and the chart feeds them.

What happens on the chart:

| Callback | When |
| --- | --- |
| `onClick(params)`, `onDblClick(params)` | A press, with its time, its price and the bar there |
| `onContextMenu(payload)` | A right-click, with where it was and what is there |
| `onCrosshairMove(params)`, `onHudUpdate(payload)` | Every move of the pointer |
| `onVisibleTimeRangeChange(payload)` | The bars on screen are others |
| `onSizeChange(payload)` | The chart got another size |
| `onRequestTextInput(id, text)` | A text or a callout was placed or double-clicked: ask for its words |
| `onSnapshot(state)` | What the chart shows has changed, at most every `snapshotThrottleMs` |
| `onEvent(event)` | All of these and more, in one |

What a toolbar or a readout stands on is `chart.state` and `chart.hud`. Both can be asked and listened to, and answer the same object until something is different:

```ts
const { hud } = chart
hud.subscribe(() => {
  const { hoveredBar } = hud.get()
  readout.textContent = hoveredBar ? `${hoveredBar.close}` : ''
})
```

The wrappers build on these two: `useChartState` and `useChartHud` (`injectChartState` and `injectChartHud` in Angular) render your component when there is something new, and there is a place in the component for a readout, a bar on top and a context menu.

To lay names of your own over the indicator panes, look for the element with `data-chart-panes`. It is as high as the panes are.

The chart is a stacking context of its own (`isolation: isolate`), so nothing in it can cover your menus.

## What the chart changes too

People draw, scroll and pick tools, and agents add indicators. So four options are not only yours:

| Option | What the chart tells |
| --- | --- |
| `drawings` | `onDrawingsChange(next, reason)` |
| `indicators` | `onIndicatorsChange(next)` |
| `viewport` | `onViewportChange(next)` |
| `activeTool` | `onActiveToolChange(tool)` |

Leave them out and the chart keeps them. Setting one says what to show from now on, and does not hold it there: people can go on drawing.

To keep them in your app, store what the callback gives you. A callback tells what the chart or its user changed and never what you have just set, so passing it back does not go round in circles. In a component it comes back with the next render. When that is late, while somebody is still dragging, the chart knows it as its own words and stays where it is. `chart.setOptions` has no such second thoughts: it always shows what you give it.

## Extensibility: Indicators and Drawings

### Custom indicator

```ts
import { forEachOnScreen } from '@pairlens/fast-financial-charts/indicators'
import type { IndicatorDefinition } from '@pairlens/fast-financial-charts/types'

const myIndicator: IndicatorDefinition = {
  type: 'custom:my-indicator',
  pane: 'overlay',
  compute: ({ bars }) => bars.map((b) => ({ ts: b.ts, value: b.close })),
  presenter: (context) => {
    const { ctx, theme, priceToY } = context
    ctx.strokeStyle = theme.axisText
    ctx.beginPath()
    forEachOnScreen(context, (point, x) => {
      ctx.lineTo(x, priceToY(Number(point.value)))
    })
    ctx.stroke()
  },
}

createChart(element, { ...options, plugins: { indicators: [myIndicator] } })
```

`priceToY` is the scale the candles are drawn on. Use it for anything that is a price, and the indicator stays on the candles on a logarithmic, percentage or inverted axis, with `scaleMargins`, and while somebody drags the axis. A value that is not a price (an oscillator in a pane of its own) needs a range of its own.

Two helpers from `/indicators` keep a presenter fast on a long history:

- `forEachOnScreen(context, (point, x, index) => ...)` goes through the values on screen, with the pixel their bar stands on and its place in `bars`.
- `rangeOfValues(values, ['value'], fallback, { padding, including })` answers the lowest and the highest of all values. It measures an array once, so answer a new array from `compute` and do not edit an old one.

### Custom drawing shape

The `DrawingShapeDefinition` interface provides full control over creation, hit-testing, handle layout, and drag behavior:

```ts
import type { DrawingShapeDefinition } from '@pairlens/fast-financial-charts/types'

const rayShape: DrawingShapeDefinition = {
  type: 'custom:ray',
  createDefault: ({ id, point }) => ({
    id,
    type: 'custom:ray',
    color: '#22c55e',
    lineWidth: 1,
    visible: true,
    points: [point, point],
  }),
  hitTest: () => null,
  // Also: width, height, bars, and the theme, for a line in its colours.
  render: ({ ctx, drawing, toX, toY, theme }) => {},
  getHandles: () => [],
  // Optional drag behavior hooks. Implement to control move/resize semantics:
  // onDrag(drawing, point) => DrawingObject
  // onShift(drawing, deltaTs, deltaPrice) => DrawingObject
  // onHandleResize(drawing, handleId, point) => DrawingObject
  // Made with a click for each point instead of being pulled open:
  // pointCount: 3
  // onPointAdded(drawing, point, index) => DrawingObject
}

createChart(element, { ...options, plugins: { drawings: [rayShape] } })
```

### Series primitives

Attach custom Canvas2D rendering to a series, on one of four layers:

| `zOrder` | Where it is drawn |
| --- | --- |
| `behindGrid` | on the background, under the grid lines |
| `behindSeries` | over the grid lines, under the candles and the volume |
| `afterSeries` (default) | over the candles and the indicators, under the drawings |
| `topmost` | over the drawings |

Primitives can render in the chart pane, price axis, and/or time axis. An axis renderer has its 0, 0 in the top left corner of that axis, and is drawn over it on every layer.

```ts
import type { SeriesPrimitiveInput } from '@pairlens/fast-financial-charts/types'

const volumeProfile: SeriesPrimitiveInput = {
  seriesId: 'BTC-USD',
  zOrder: 'behindSeries',
  paneRenderer: ({ ctx, width, height, bars, coords }) => {
    // Custom Canvas2D drawing with full coordinate helpers
    for (const bar of bars) {
      const x = coords.indexToX(bars.indexOf(bar))
      const y = coords.priceToY(bar.close)
      // ... draw volume profile bars
    }
  },
}

createChart(element, { ...options, plugins: { primitives: [volumeProfile] } })
```

A primitive is drawn with the chart, so it follows every pan, zoom and tick. When only its own data changed, call `chart.redraw()`.

`width` and `height` in a `paneRenderer` are the plot area, with the axis gutters already subtracted, so they share the coordinate space the candles are drawn in. Use `coords` for anything data-driven and treat `width`/`height` as the drawable bounds.

Coordinate helpers available: `priceToY`, `indexToX`, `timeToX`, `yToPrice`, `xToIndex`. `priceToY` takes a price and `yToPrice` returns one on every scale, percentages included. `timeToX` answers `null` for a time without a bar, and for a time after the last bar it answers where that bar will be.

### Custom series

Define entirely new series types with custom data formats and Canvas2D rendering. Custom series don't modify the WebGL pipeline: they render as Canvas2D overlays.

```ts
import type { CustomSeriesDefinition } from '@pairlens/fast-financial-charts/types'

const heatmapDef: CustomSeriesDefinition = {
  type: 'custom:heatmap',
  label: 'Heatmap',
  renderer: ({ ctx, visibleBars, coords, color }) => {
    for (const bar of visibleBars) {
      const x = coords.timeToX(bar.ts)
      if (x === null) continue
      const y = coords.priceToY(bar.value as number)
      const intensity = bar.intensity as number
      ctx.fillStyle = `rgba(255, 0, 0, ${intensity})`
      ctx.fillRect(x - 3, y - 3, 6, 6)
    }
  },
  priceRange: (bars) => {
    const values = bars.map((b) => b.value as number).filter(Boolean)
    return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null
  },
}

createChart(element, {
  ...options,
  plugins: { customSeries: [heatmapDef] },
  customSeries: [{
    id: 'heat-1',
    type: 'custom:heatmap',
    bars: [{ ts: 1700000000000, value: 64000, intensity: 0.8 }],
  }],
})
```

The bars of a custom series are placed by their time. They may start later than the candles, have gaps, or go on after the last candle. `visibleBars` are the ones on screen, `coords.timeToX(ts)` answers for every time, and `coords.indexToX(visibleStartIndex + i)` is where `visibleBars[i]` stands.

Custom series support optional `compute()` preprocessing, custom `priceRange()` for y-axis contribution, and per-pane routing.

## Coordinate Conversion APIs

Convert between data space and pixel coordinates:

```ts
const y = chart.priceToCoordinate(64000) // price → Y pixel
const price = chart.coordinateToPrice(150) // Y pixel → price
const x = chart.timeToCoordinate(ts) // timestamp → X pixel
const ts = chart.coordinateToTime(300) // X pixel → timestamp
```

Right of the last bar `coordinateToTime` answers when the bar there will open. `null` means that the chart has no bars.

## Data Read-Back APIs

```ts
const bars = chart.data('BTC-USD') // all bars for series
const bar = chart.dataByIndex(42, 'BTC-USD') // specific bar by index
const removed = chart.pop(10, 'BTC-USD') // remove last 10 bars
const order = chart.seriesOrder() // rendering order
chart.setSeriesOrder(['ETH-USD', 'BTC-USD']) // reorder series
```

## AI / MCP Integration

The package exposes an MCP-compatible tools layer:

```ts
import { createChartMcpAdapter } from '@pairlens/fast-financial-charts/mcp'

const mcp = createChartMcpAdapter(chart)
const schema = mcp.getSchema()

await mcp.execute('addIndicator', {
  type: 'RSI',
  seriesId: 'BTC-USD',
  params: { period: 14 },
})
```

53 MCP tools organized by category:

- **Indicator commands**: `addIndicator`, `removeIndicator`, `removeAllIndicators`, `updateIndicator`.
- **Drawing commands**: `addDrawing`, `updateDrawing`, `removeDrawing`, `clearDrawings`.
- **View commands**: `setViewport`, `scrollToLatest`, `scrollToPosition`, `fitContent`, `setCompareMode`, `setChartType`, `setPriceScaleMode`.
- **Data mutation**: `applyTick`, `applyTicks`, `appendBar`, `replaceSeries`, `popBars`.
- **Data read-back**: `getData` (with `limit`/`offset` pagination), `getDataByIndex`, `getSeriesOrder`, `setSeriesOrder`.
- **Coordinate conversion**: `priceToCoordinate`, `coordinateToPrice`, `timeToCoordinate`, `coordinateToTime`.
- **Pane management**: `addPane`, `removePane`, `swapPanes`, `updatePane`, `getPaneLayout`.
- **Series primitives**: `addPrimitive`, `removePrimitive`, `listPrimitives`.
- **Custom series**: `addCustomSeries`, `removeCustomSeries`, `updateCustomSeriesData`, `listCustomSeries`.
- **Theme**: `setTheme` applies a partial theme at runtime.
- **History**: `undo`, `redo`.
- **Agent ops**: `getChartState`, `getVisibleData`, `getIndicatorValue`, `getDrawingState`, `getCapabilities`, `subscribeEvents`, `getEvents`, `unsubscribeEvents`, `screenshot`, `takeScreenshot` (with `includeCrosshair`/`includeOverlays` options).

### Event subscriptions for agents

An agent has no callback, so the chart writes down what it subscribes to and
tells it when asked:

```ts
await mcp.execute('subscribeEvents', {
  events: ['click', 'drawingsChange', 'indicatorComputeComplete'],
})
// { subscriptionId: 'sub_4k2j9xa' }

// Later, as often as it likes:
await mcp.execute('getEvents', {})
// { events: [{ type, payload, at, count }, ...], missed: 0 }
```

`getEvents` returns what happened since the last call, oldest first, and forgets
it. Every press (`click`, `dblclick`, `contextmenu`) is told on its own, up to
the last 100; `missed` says how many older ones were dropped. Everything else is
told once per kind with its latest payload, and `count` says how often it
happened, so a drawing that was dragged is one `drawingsChange` and not two
hundred. `at` is the time in milliseconds.

A second agent subscribes for itself and passes its `subscriptionId`. Without
one, `getEvents` reads all subscriptions and `unsubscribeEvents` ends the named
events in all of them. Any event of `onEvent` can be subscribed to.
`indicatorComputeComplete` says that the values of an indicator are ready for
`getIndicatorValue`.

Runtime validation rejects malformed payloads for deterministic tool execution.

## A wrapper for another framework

What the packages do is little, and the core has what it takes: `createChart`, `destroy`, and `sync`, which takes all the options after every render and finds out by itself what is new in them. This is the whole of it for a custom element, which Lit, Astro, htmx and a page with no framework at all can use:

```ts
import { createChart } from '@pairlens/fast-financial-charts'
import type { Chart, ChartOptions } from '@pairlens/fast-financial-charts'

export class PairChart extends HTMLElement {
  chart?: Chart
  #options?: ChartOptions

  /** All of them, as often as somebody renders. */
  set options(options: ChartOptions) {
    this.#options = options
    if (this.chart) this.chart.sync(options)
    else this.connectedCallback()
  }

  connectedCallback() {
    if (!this.isConnected || !this.#options) return
    this.chart ??= createChart(this, this.#options)
  }

  disconnectedCallback() {
    this.chart?.destroy()
    this.chart = undefined
  }
}

customElements.define('pair-chart', PairChart)
```

```ts
const element = document.querySelector<PairChart>('pair-chart')!
element.options = { series: [{ id: 'BTC-USD', bars }], timeframe: '1h' }
```

Give the element a height and `display: block`: elements of your own have neither.

Three things to get right in any framework:

- **Give the chart plain data.** Bars inside a deep proxy work, but every read of a price goes through it. Keep them in a signal, or whatever yours has for values it does not look into.
- **Make it where the page is.** `createChart` needs an element, so it belongs in the hook that runs in the browser after mounting, never in one that runs on the server.
- **Let `chart.state` and `chart.hud` drive what you draw on top.** They are `{ get, subscribe }`, the shape that `useSyncExternalStore`, stores and signals can follow.

Built one that others could use? Open an issue. More packages can join this repository.

## Performance recommendations

- Send prices with `applyTick` and `applyTicks`, never through `series`.
- Batch ticks that arrive together.
- Keep the same `bars` array until there are other bars.
- Read `chart.hud` and `chart.state` only in the small components that show them.
- Leave out `onHudUpdate` and `onCrosshairMove` when `chart.hud` will do: it tells once per frame, they tell with every move.
- `performance.enableHiDpi: false` draws a quarter of the pixels on a screen with a density of 2, and looks like it.

## Architecture

Core goals:

- Performance-first rendering for large OHLCV datasets and live tick streams.
- Headless composition so parent apps fully own UI chrome (menus, HUDs, toolbars, modals).
- Composable architecture where indicator calculation and rendering are separate concerns.
- AI-first deterministic control surface through MCP-compatible tool schemas and executor.
- Extensibility for custom indicators, custom drawing shapes, series primitives, and custom series types.

The library is split into three layers:

- Core engine: data stores, render pipeline, interaction model, command bus.
- Feature modules: indicators, drawings, MCP tooling, theme resolution.
- `createChart`: puts the canvases on the page, starts the engine, and answers with what may be used of it.

React, Svelte, Solid, Vue and Angular are packages of their own around `createChart`.

The engine itself is a conductor. Each of its parts does one thing and knows only what it is given, so it can be read, and tested, by itself (`packages/core/src/core/engine/`):

| Part | What it does |
| --- | --- |
| `chart-engine.ts` | Holds the parts together. Options, data, commands and events come in here |
| `plot.ts` | Where things are: pixels to bars and prices, and back |
| `viewport-motion.ts` | Pan, throw, zoom and scroll along the time axis |
| `drawing-editor.ts`, `drawing-maker.ts`, `drawing-history.ts` | Moving drawings, making them, undo and redo |
| `input/` | Pointer, touch, wheel and keys |
| `paint/` | Which layer is drawn again, in which order |
| `chart-layers.ts` | The canvases: sizes, clearing, screenshots |
| `chart-indicators.ts` | When indicators are computed, in the worker or by the host |
| `chart-store.ts`, `command-bus.ts` | State, and the commands that change it |

High-level pipeline:

1. Parent provides initial `series[]` and config.
2. Engine builds WebGL2 + Canvas overlay stack.
3. A frame draws the layers that changed and leaves the others as they are.
4. Ticks and bars go straight to the engine, which changes one bar and draws two layers.
5. Indicators compute in a worker (or inline as a fallback) while the chart goes on drawing.
6. Parent receives chart events and renders custom UI around chart state.

## Rendering Model

The chart uses a layered canvas stack:

From back to front:

- Grid canvas (Canvas2D): the background, the grid lines and the primitives of `behindGrid` and `behindSeries`.
- Main canvas (WebGL2): the series and its volume.
- Overlay canvas (Canvas2D): overlay indicators, drawings, primitives, custom series, price lines, markers and the axes.
- UI canvas (Canvas2D): the crosshair, handles and hover.
- Indicator canvas and indicator UI canvas (Canvas2D): the panes below the chart and the crosshair on them.

| What happens | What is drawn again |
| --- | --- |
| Pan, zoom, new bars, a dragged axis | Everything |
| A tick inside the last bar | Series, overlay |
| New indicator values | Overlay, panes |
| Bid and ask, a drawing, a price line | Overlay |
| The pointer moves | UI |

With a primitive behind the candles the grid canvas goes along with the overlay.

Why this split:

- Geometry stays in GPU path.
- Text/UI avoids WebGL font-atlas complexity.
- Crosshair/pointer movement only invalidates cheap UI layers.

## Performance Design Decisions

- Dirty flags + RAF scheduler: render only changed layers.
- Viewport slicing: render complexity scales with visible bars, not full dataset size.
- Live ticks: a tick inside the last bar rewrites that bar on the graphics card, for every chart type but the ones that make bricks out of bars. The background grid and the indicator panes are left alone.
- Burst ingestion API: `applyTicks(updates)` for batched live feeds.
- Snapshot split: lightweight snapshots by default; heavy data only by explicit request.
- Indicators keep a pace of their own: each one computes by itself, about eleven times a second on a live feed, and answers that arrive together are drawn together.
- Indicator worker: one for all charts of a page. Bars go out as transferred numbers and only where they are different. Values come back only where they are different.
- One interleaved buffer per chart type, written once per change of the data. Prices lie in it as the distance from a price nearby, because the graphics card counts with seven digits and a bitcoin needs more to keep its cents.
- Cached hex→RGBA conversion: color parsing runs once on theme change, not per frame.
- The range of an indicator pane is measured once per calculation, not once per frame.
- `getBoundingClientRect` is asked once per visit of the pointer: moving it performs no layout recalculation.
- WebGL context loss recovery: `webglcontextlost` / `webglcontextrestored` handlers re-initialize programs and re-upload buffers.
- `preserveDrawingBuffer: false` for lower GPU overhead.
- Options are compared with the ones before, each the way it needs it: bars by their array, the small ones by what is in them. A render of the page that changes nothing costs the chart nothing.
- MCP `getData` pagination: `limit`/`offset` params avoid cloning full bar arrays for large datasets.
- GPU-side viewport transform: NDC conversions moved to vertex shader uniforms. Viewport pan/zoom is O(1) uniform update with no buffer refill. All bars buffered once, and only the ones on screen are drawn.
- Pre-bucketed z-order cache in PrimitiveRegistry: O(1) render-time lookup per z-order layer, rebuilt lazily on mutation only.
- Visible-instance cache in CustomSeriesStore: avoids per-frame array allocation for custom series visibility filtering.

## Current Scope

Included:

- WebGL2 geometry rendering + Canvas2D overlays.
- Sixteen chart types: candles, Heikin-Ashi, hollow candles, bar (OHLC), high-low, line, step line, area, HLC area, baseline, histogram, column, Renko, line break, Kagi, point and figure.
- Four price scale modes: normal, logarithmic, percentage, indexedTo100.
- Configurable price scale (inverted, margins, border, ticks).
- Time scale configuration (rightOffset, barSpacing, edge clamping, auto-scroll control).
- Multi-series comparison (indexed, price, dual-axis).
- Crosshair modes (normal, magnet, hidden) with per-line styling.
- Watermark support (text, alignment, font, color).
- Series annotations: price lines and markers (buy/sell signals, shapes).
- 91 built-in indicators and 42 drawing tools (lines, channels, shapes, annotations, five Fibonacci tools, Gann fan and box, harmonic patterns, position projections, measurement).
- Smart time-axis date formatting (adapts label format to visible time span).
- Crosshair price/time labels on axes, last-close price line.
- Configurable price precision per series.
- Drawings in layers, in front of the candles and behind them.
- Drawing edit workflow with keyboard shortcuts and undo/redo.
- Touch/pinch-zoom and inertial scrolling with granular gesture control.
- Programmatic navigation: `fitContent()`, `scrollToPosition()` with animation.
- Coordinate conversion APIs (price/time ↔ pixel).
- Data read-back APIs with pagination (`data`, `dataByIndex`, `pop`).
- Series z-ordering (`seriesOrder`, `setSeriesOrder`).
- Enhanced screenshot capture with configurable layers.
- Localization (locale, custom price/time formatters).
- Light and dark theme presets, configurable grid layout.
- GPU-side viewport transform: O(1) pan/zoom via vertex shader uniforms, all-bars buffer.
- Multi-pane management API (N-pane system with resizable separators and per-pane price scales).
- Series primitives plugin (custom Canvas2D rendering at 4 z-order layers on pane, price axis, time axis).
- Custom series plugin (developer-defined series types with custom data formats and Canvas2D rendering).
- MCP schema + executor with 53 AI-native tools.

Planned for next iterations:

- Alerts.
- Replay mode.
- Extended layout/template persistence.
