# Fast Financial Charts: API Guide

The complete configuration and extension reference for `@pairlens/fast-financial-charts`. For the overview, install, and quick start, see the [README](../README.md). For the full indicator list with parameters, see [INDICATORS.md](../INDICATORS.md).

- [Package format](#package-format)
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
- [Headless composition](#headless-composition-shadcn-friendly)
- [Controlled vs uncontrolled state](#controlled-vs-uncontrolled-state)
- [Extensibility: indicators and drawings](#extensibility-indicators-and-drawings)
- [Coordinate conversion APIs](#coordinate-conversion-apis)
- [Data read-back APIs](#data-read-back-apis)
- [AI / MCP integration](#ai--mcp-integration)
- [Tree-shakeable entry points](#tree-shakeable-entry-points)
- [Performance recommendations](#performance-recommendations-for-consumers)
- [Architecture](#architecture)
- [Rendering model](#rendering-model)
- [Performance design decisions](#performance-design-decisions)
- [Current scope](#current-scope)

## Package format

The package ships prebuilt JavaScript and type declarations. No loader, transpiler, or bundler configuration is required. Every entry point resolves to both ESM and CommonJS with matching `.d.ts`:

|           | Output              | Notes                                                                           |
| --------- | ------------------- | ------------------------------------------------------------------------------- |
| `import`  | `dist/esm`          | ES2022, one module per source file, fully tree-shakeable (`sideEffects: false`) |
| `require` | `dist/cjs`          | Same tree transpiled to CommonJS                                                |
| Types     | `.d.ts` beside both | Resolves under `bundler`, `node16`, and legacy `node10` resolution              |

Every release is gated on a smoke test that packs the tarball, installs it into a clean project, and checks that all eleven subpaths import under Node ESM, `require` under CommonJS, bundle for the browser with no TypeScript loader configured, and typecheck under both `bundler` and `node16` resolution, alongside [`publint --strict`](https://publint.dev) and [`are-the-types-wrong`](https://arethetypeswrong.github.io), which pass clean. For the 2.0.0 release, production builds against the packed tarball were additionally verified by hand on Next.js 15 (webpack and Turbopack) and Vite 7. Because the shipped worker is real JavaScript, those bundlers code-split the indicator Web Worker (`new Worker(new URL(...), { type: 'module' })`) into its own chunk with no configuration; where a bundler cannot resolve it, the engine falls back to inline indicator compute rather than failing.

Installing straight from GitHub (`bun add github:Pairlens/fast-financial-charts`) also works and yields the same package layout.

React is an optional peer dependency. At runtime the core engine (`@pairlens/fast-financial-charts`, `/mcp`, `/indicators`, `/drawings`, `/theme`) never imports React. Only the `@pairlens/fast-financial-charts/react` entry points do, and they need React 19+. At the type level the shipped declarations reference `@types/react` for the React component's prop types (`style`, the `renderHud`/`renderTopBar` slots), so `@types/react` is declared as an optional peer; TypeScript users who never touch React should install it as a dev dependency to typecheck against `/types`.

Node 18 or newer is required for tooling; the runtime itself targets any browser with WebGL2.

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

## Price Scale Modes

Four price scale modes for different analysis contexts:

```tsx
<FastFinancialChart priceScaleMode="percentage" />
```

| Mode           | Description                                                           |
| -------------- | --------------------------------------------------------------------- |
| `normal`       | Linear price scale (default)                                          |
| `logarithmic`  | Log scale for assets with wide price ranges (BTC, high-growth stocks) |
| `percentage`   | Percentage change from first visible bar's close                      |
| `indexedTo100` | Normalized to 100 at first visible bar                                |

Additional price scale configuration:

```tsx
<FastFinancialChart
  priceScale={{
    mode: 'logarithmic',
    inverted: false,
    scaleMargins: { top: 0.1, bottom: 0.1 },
    borderVisible: true,
    ticksVisible: true,
  }}
/>
```

## Time Scale Configuration

```tsx
<FastFinancialChart
  timeScale={{
    rightOffset: 5, // empty bars after last data point, where the chart rests
    barSpacing: 8, // pixels per bar
    minBarSpacing: 2,
    maxBarSpacing: 32,
    fixLeftEdge: true, // prevent scrolling past first bar
    fixRightEdge: false,
    shiftVisibleRangeOnNewBar: true, // move along while the last bar is on screen
  }}
/>
```

### The time to come

The axis goes on after the last bar. Panning there leaves at least two bars in view, unless `fixRightEdge` is set, and zooming never opens more of it than there is already.

Every empty slot stands for a bar that has not happened yet, so drawings can end there, the crosshair reads its time and the axis labels it. Bars that come at an even pace go on at that pace. When a week of history is loaded, the last seven days repeat, which keeps the nights and the weekends of a stock out of the axis. A public holiday is not known in advance.

A moment between two bars is in the bar that opened before it: 13:25 is on the 13:00 candle of an hourly chart.

## Crosshair Modes

```tsx
<FastFinancialChart
  crosshairConfig={{
    mode: 'magnet', // 'normal' | 'magnet' | 'hidden'
    vertLine: { color: '#ffffff33', width: 1, style: 'dashed', visible: true },
    horzLine: {
      color: '#ffffff33',
      width: 1,
      style: 'dotted',
      labelVisible: true,
    },
  }}
/>
```

- **normal**: free-moving crosshair follows pointer.
- **magnet**: horizontal line snaps to nearest bar's close price.
- **hidden**: crosshair disabled.

## Watermark

```tsx
<FastFinancialChart
  watermark={{
    text: 'BTC/USD',
    color: '#ffffff11',
    fontSize: 48,
    horzAlign: 'center',
    vertAlign: 'center',
  }}
/>
```

## Series Annotations

### Price lines

Horizontal lines bound to a series at specific prices:

```tsx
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

```tsx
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

```tsx
<FastFinancialChart
  panes={[
    { id: 'rsi-pane', stretchFactor: 1, minHeight: 80, label: 'RSI' },
    { id: 'volume-pane', stretchFactor: 1, minHeight: 60, label: 'Volume' },
  ]}
  indicators={[
    {
      type: 'RSI',
      seriesId: 'BTC-USD',
      params: { period: 14 },
      pane: 'rsi-pane',
    },
    { type: 'Volume', seriesId: 'BTC-USD', pane: 'volume-pane' },
  ]}
/>
```

Programmatic pane management:

```tsx
chartRef.current?.addPane({ stretchFactor: 1, minHeight: 60, label: 'Custom' })
chartRef.current?.removePane('rsi-pane')
chartRef.current?.swapPanes('rsi-pane', 'volume-pane')

// In CSS pixels: the chart with its axes, and all panes below it.
const { mainHeight, indicatorHeight } = chartRef.current!.getPaneLayout()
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
own `color`, `lineWidth`, `lineStyle`, `visible` and `locked` state, and every
anchor snaps to the nearest OHLC value when `interaction.drawingSnap` is on.
Editing is undoable across all of them.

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

| Tool        | Points | Description                                                 |
| ----------- | ------ | ----------------------------------------------------------- |
| `channel`   | 3      | Baseline plus a third point that offsets the parallel line  |
| `pitchfork` | 3      | Andrews pitchfork                                           |
| `polyline`  | any    | Connected segments, finalized on double-click               |
| `arc`       | 3      | Quadratic curve with the middle point as the control handle |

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
| `fibonacci`     | 2      | Fibonacci retracement with configurable levels |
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
| `elliott-wave`     | any    | Wave count, finalized on double-click  |

### Projection and measurement

| Tool               | Description                                                           |
| ------------------ | --------------------------------------------------------------------- |
| `long-position`    | Entry and target with a shaded zone and a signed percentage label     |
| `short-position`   | The inverse, for short setups                                         |
| `forecast`         | Base range with entry and target projections extending right          |
| `anchored-vwap`    | VWAP computed forward from the bar you anchor it to, on typical price |
| `measure`          | Ad-hoc ΔPrice and % between two points                                |
| `date-range`       | Span across the time axis                                             |
| `price-date-range` | Span across both axes at once                                         |

Line and rectangle drawings show ΔPrice and % change measurement labels when a second point is set. Custom tools register through `DrawingShapeDefinition` and get the same hit-testing, editing and persistence as the built-ins.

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
- **Keyboard shortcuts**: undo/redo, lock, hide, fit, delete, escape. With several charts on a page they go to the one the pointer was on last.

Wheel zoom glides: each event moves a target and a `requestAnimationFrame` loop eases the displayed span toward it (time constant 90 ms for discrete notches, 40 ms for a trackpad stream). A burst of notches compounds into one motion that speeds up and settles. Set `handleScale.smoothWheel: false` to snap per event instead.

### Zoom limits

- `performance.viewportMinBars` (default 5) is the fewest bars a gesture can leave on screen.
- `timeScale.maxBarSpacing` is the most pixels per bar (default: half the plot width, so two bars fill it). The stricter of the two wins.
- `timeScale.minBarSpacing` is the fewest pixels per bar (default 0.5), the zoom-out ceiling for gestures. Programmatic viewports (`fitContent`, presets, `setViewport`) are not bounded by it.

### Touch (mobile / tablet)

- **One-finger drag**: pan with inertia.
- **Two-finger pinch**: zoom the time axis about the midpoint between the fingers; moving both fingers pans.

### Inertial scrolling

After a pan gesture, the chart decelerates using an exponential decay (factor 0.92 per frame via `requestAnimationFrame`) until velocity drops below a twentieth of a bar per frame.

### Granular interaction control

Disable individual gestures without affecting others:

```tsx
<FastFinancialChart
  interaction={{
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
  }}
/>
```

### Programmatic navigation

```tsx
chartRef.current?.fitContent()
chartRef.current?.scrollToPosition(barIndex, true) // animated scroll
```

## Theming

### Partial theme override

Provide partial theme input and override only what you need:

```tsx
<FastFinancialChart
  theme={{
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
  }}
/>
```

Theme updates are supported at runtime and trigger only the relevant overlay/UI redraw paths.

### Labels, grid and panes

All of these are optional. Without them the chart looks the way it did before they existed.

| Field | What it does | Default |
| --- | --- | --- |
| `fontFamilyLabel` | Face of words and dates: the time axis, titles of price lines, marker texts | `fontFamilyMono` |
| `fontSizeLabel` | Their size in CSS pixels | one less than `fontSizeAxis` |
| `axisLabelText` | Text on the filled tags of the price axis | white on the last price, `axisBackground` on the others |
| `layout.labelHeight` | Height of those tags | `16` |
| `layout.labelRadius` | Corners of the tags on both axes and of the crosshair's | `0` |
| `layout.gridColumns` | `0` leaves out the vertical lines and the line above the time axis | `8` |
| `layout.indicatorTitles` | `false` when your app shows the names of its indicators itself | `true` |
| `layout.indicatorPanes` | `'grow'` gives the panes under the chart more height the more there are: 24% for one and 16% for each more, up to 56%, until somebody drags the divider | `'fixed'`, 28% for all of them |
| `indicator.supertrend.up` | `'line'` draws SuperTrend and Parabolic SAR in the colour of the indicator, on both sides of the price | a colour |

A price line can carry its title as a solid tag next to the axis: `{ price, color, title: 'Entry', titleChip: true }`.

To lay names of your own over the indicator panes, look for the element with `data-chart-panes`. It is as high as the panes are.

### Theme presets

```tsx
import { getThemePreset, DARK_THEME_TOKENS, LIGHT_THEME_TOKENS } from '@pairlens/fast-financial-charts/theme'

// Retrieve a full theme token set by name
const tokens = getThemePreset('light')  // or 'dark'

<FastFinancialChart theme={tokens} />
```

## Localization

```tsx
<FastFinancialChart
  localization={{
    locale: 'de-DE',
    priceFormatter: (price) =>
      price.toLocaleString('de-DE', { minimumFractionDigits: 2 }),
    timeFormatter: (ts) => new Date(ts).toLocaleString('de-DE'),
  }}
/>
```

`locale` picks the month names on the time axis, and `timeFormatter` formats the
crosshair readout. Axis tick labels come from `timeScale.tickMarkFormatter`,
which gets the timestamp plus the kind of calendar boundary the tick sits on:

```tsx
<FastFinancialChart
  timeScale={{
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
  }}
/>
```

Ticks land on calendar boundaries (year, month, day, hour, minute) and each
label says only what changed since the one before it, so an intraday chart reads
`28  04:00  08:00  …` instead of repeating the date on every tick. Labels are
measured before they are drawn and never overlap: when space runs short the more
significant boundary keeps its label and the plainer ones drop out. Custom
labels go through the same measurement, so a wide formatter just yields fewer
ticks.

## Headless Composition (ShadCN-Friendly)

The package ships no Tailwind classes and has no dependency on any CSS framework. All internal layout uses inline styles. Parent apps can own all UI chrome via event callbacks and render slots:

- `onContextMenu(payload)`
- `onHudUpdate(payload)`
- `onEvent(event)`
- `onClick(params)`: click with time, price, series data
- `onDblClick(params)`: double-click with same payload
- `onCrosshairMove(params)`: pointer move with hovered bar data
- `onVisibleTimeRangeChange(payload)`: viewport range updates
- `onSizeChange(payload)`: container resize
- `renderTopBar(ctx)`
- `renderHud(ctx)`
- `renderContextMenu(ctx)`
- `renderIndicatorPaneHeader(indicators)`: custom header above indicator panes

This allows your app to use ShadCN or any design system without fighting chart internals.

## Controlled vs Uncontrolled State

`FastFinancialChart` supports controlled or uncontrolled operation for expensive domains:

```tsx
<FastFinancialChart
  controlled={{
    viewport: false,
    drawings: false,
    indicators: false,
  }}
/>
```

Guidance:

- Use uncontrolled for real-time trading to minimize prop-sync churn.
- Use controlled when external state manager is source of truth.
- For controlled mode, pass stable references and update only when value actually changes.

## Extensibility: Indicators and Drawings

### Custom indicator

```tsx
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

<FastFinancialChart plugins={{ indicators: [myIndicator] }} />
```

`priceToY` is the scale the candles are drawn on. Use it for anything that is a price, and the indicator stays on the candles on a logarithmic, percentage or inverted axis, with `scaleMargins`, and while somebody drags the axis. A value that is not a price (an oscillator in a pane of its own) needs a range of its own.

Two helpers from `/indicators` keep a presenter fast on a long history:

- `forEachOnScreen(context, (point, x, index) => ...)` goes through the values on screen, with the pixel their bar stands on and its place in `bars`.
- `rangeOfValues(values, ['value'], fallback, { padding, including })` answers the lowest and the highest of all values. It measures an array once, so answer a new array from `compute` and do not edit an old one.

### Custom drawing shape

The `DrawingShapeDefinition` interface provides full control over creation, hit-testing, handle layout, and drag behavior:

```tsx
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
  render: () => {},
  getHandles: () => [],
  // Optional drag behavior hooks. Implement to control move/resize semantics:
  // onDrag(drawing, point) => DrawingObject
  // onShift(drawing, deltaTs, deltaPrice) => DrawingObject
  // onHandleResize(drawing, handleId, point) => DrawingObject
}

<FastFinancialChart plugins={{ drawings: [rayShape] }} />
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

```tsx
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

<FastFinancialChart plugins={{ primitives: [volumeProfile] }} />
```

A primitive is drawn with the chart, so it follows every pan, zoom and tick. When only its own data changed, call `chartRef.current?.redraw()`.

`width` and `height` in a `paneRenderer` are the plot area, with the axis gutters already subtracted, so they share the coordinate space the candles are drawn in. Use `coords` for anything data-driven and treat `width`/`height` as the drawable bounds.

Coordinate helpers available: `priceToY`, `indexToX`, `timeToX`, `yToPrice`, `xToIndex`. `priceToY` takes a price and `yToPrice` returns one on every scale, percentages included. `timeToX` answers `null` for a time without a bar, and for a time after the last bar it answers where that bar will be.

### Custom series

Define entirely new series types with custom data formats and Canvas2D rendering. Custom series don't modify the WebGL pipeline: they render as Canvas2D overlays.

```tsx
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

<FastFinancialChart
  plugins={{ customSeries: [heatmapDef] }}
  customSeries={[{
    id: 'heat-1',
    type: 'custom:heatmap',
    bars: [{ ts: 1700000000000, value: 64000, intensity: 0.8 }],
  }]}
/>
```

The bars of a custom series are placed by their time. They may start later than the candles, have gaps, or go on after the last candle. `visibleBars` are the ones on screen, `coords.timeToX(ts)` answers for every time, and `coords.indexToX(visibleStartIndex + i)` is where `visibleBars[i]` stands.

Custom series support optional `compute()` preprocessing, custom `priceRange()` for y-axis contribution, and per-pane routing.

## Coordinate Conversion APIs

Convert between data space and pixel coordinates:

```tsx
const y = chartRef.current?.priceToCoordinate(64000) // price → Y pixel
const price = chartRef.current?.coordinateToPrice(150) // Y pixel → price
const x = chartRef.current?.timeToCoordinate(ts) // timestamp → X pixel
const ts = chartRef.current?.coordinateToTime(300) // X pixel → timestamp
```

Right of the last bar `coordinateToTime` answers when the bar there will open. `null` means that the chart has no bars.

## Data Read-Back APIs

```tsx
const bars = chartRef.current?.data('BTC-USD') // all bars for series
const bar = chartRef.current?.dataByIndex(42, 'BTC-USD') // specific bar by index
const removed = chartRef.current?.pop(10, 'BTC-USD') // remove last 10 bars
const order = chartRef.current?.seriesOrder() // rendering order
chartRef.current?.setSeriesOrder(['ETH-USD', 'BTC-USD']) // reorder series
```

## AI / MCP Integration

The package exposes an MCP-compatible tools layer:

```ts
import { createChartMcpAdapter } from '@pairlens/fast-financial-charts/mcp'

const mcp = createChartMcpAdapter(chartRef.current)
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

## Tree-Shakeable Entry Points

Use targeted imports to reduce bundle size:

- `@pairlens/fast-financial-charts`: core engine (no React)
- `@pairlens/fast-financial-charts/react`: `<FastFinancialChart />`, `<DepthChart />`, hooks
- `@pairlens/fast-financial-charts/types`
- `@pairlens/fast-financial-charts/mcp`
- `@pairlens/fast-financial-charts/indicators`
- `@pairlens/fast-financial-charts/drawings`
- `@pairlens/fast-financial-charts/theme`
- `@pairlens/fast-financial-charts/financial-chart`
- `@pairlens/fast-financial-charts/depth-chart`
- `@pairlens/fast-financial-charts/react/financial-chart`
- `@pairlens/fast-financial-charts/react/depth-chart`

Every entry point is emitted per-source-file rather than pre-bundled, so all of them share one copy of the module graph no matter how many you import, and `sideEffects: false` lets your bundler drop what you do not touch. Importing all eleven at once produces a ~576 kB unminified browser bundle; a React candlestick chart with indicators lands far below that.

## Performance Recommendations for Consumers

- Prefer imperative update methods (`applyTick`, `applyTicks`, `appendBar`) for live feeds.
- Keep `series` prop reference stable after initial mount.
- Avoid controlling `drawings`/`viewport` unless required by product architecture.
- Batch incoming ticks before dispatch when possible.
- Keep `enableHiDpi` enabled only when visual requirements need it on very high-density canvases.
- Use `snapshotThrottleMs` and consume `onSnapshot` only where needed.
- Offload non-chart UI work from pointer-move events.

## Architecture

Core goals:

- Performance-first rendering for large OHLCV datasets and live tick streams.
- Headless composition so parent apps fully own UI chrome (menus, HUDs, toolbars, modals).
- Composable architecture where indicator calculation and rendering are separate concerns.
- AI-first deterministic control surface through MCP-compatible tool schemas and executor.
- Extensibility for custom indicators, custom drawing shapes, series primitives, and custom series types.

The library is split into three layers:

- Core engine (no React): data stores, render pipeline, interaction model, command bus.
- Feature modules: indicators, drawings, MCP tooling, theme resolution.
- React adapter: `<FastFinancialChart />`, imperative ref API, hooks, render slots.

The engine itself is a conductor. Each of its parts does one thing and knows only what it is given, so it can be read, and tested, by itself (`src/core/engine/`):

| Part | What it does |
| --- | --- |
| `chart-engine.ts` | Holds the parts together. Props, data, commands and events come in here |
| `plot.ts` | Where things are: pixels to bars and prices, and back |
| `viewport-motion.ts` | Pan, throw, zoom and scroll along the time axis |
| `drawing-editor.ts`, `drawing-history.ts` | Making and moving drawings, undo and redo |
| `input/` | Pointer, touch, wheel and keys |
| `paint/` | Which layer is drawn again, in which order |
| `chart-layers.ts` | The canvases: sizes, clearing, screenshots |
| `chart-indicators.ts` | When indicators are computed, in the worker or by the host |
| `chart-store.ts`, `command-bus.ts` | State, and the commands that change it |

High-level pipeline:

1. Parent provides initial `series[]` and config.
2. Engine builds WebGL2 + Canvas overlay stack.
3. A frame draws the layers that changed and leaves the others as they are.
4. Tick/bar updates flow through imperative ref for O(1) hot path updates.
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
- Shallow-compare guard on React `updateProps`: rest-spread props reference is compared by key before calling engine, eliminating unnecessary work on parent re-renders.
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
- Measurement labels on line/rectangle drawings (ΔPrice, %).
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
