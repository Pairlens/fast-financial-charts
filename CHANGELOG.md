# Changelog

All notable changes to `@pairlens/fast-financial-charts` and its packages for
React, Svelte, Solid, Vue and Angular are documented here. They have the same version.
This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

The 42 drawing tools are drawn anew, and all of them are used the same way.

### Added

- **A click for each point, for every tool.** The drawing is there on the way to
  the next point. Pulling still does two in one go. Shift goes straight on, Alt lets
  go of the magnet, Enter ends a polyline, Backspace takes a point back. It works
  with a finger too.

- **Layers.** `behindSeries` puts the lines of a drawing behind the candles, with
  its words and prices in front. `arrangeDrawings` and `stepDrawing` change the
  order, `]`, `[` and Alt with the arrows do it from the keyboard, and
  `previewArrangement` shows an order while somebody drags a row of your list.

- **What a toolbar of your own needs.** The events `drawingPlacing`,
  `drawingPlaceChange` and `drawingWordsRequest`, and the commands
  `findDrawingRoom`, `getDrawingPlace`, `writeInDrawing`, `highlightDrawing`,
  `previewDrawing`, `selectDrawing` and `duplicateDrawing`.
  [The API guide](docs/API.md#your-own-bar-beside-a-drawing) has a bar beside a
  drawing in ten lines.

- **Placing points without a pointer**: `aimDrawing`, `placeDrawingPoint`,
  `takeBackDrawingPoint`, `finishDrawing` and `dropDrawing`. And `createDrawing`
  from `/drawings`, which makes a drawing from a tool and its points.

- **`showPartDrawn`** shows a drawing or an indicator as if it was still being
  drawn, and says where the pen is. For an AI or a lesson that draws while somebody
  looks. [The API guide](docs/API.md#drawing-something-while-somebody-looks) has the
  whole of it.

- **A stop in long and short positions**, with what can be won for what can be
  lost, and which of the two came first.

- **A name on a level or a box** (`label`), and a small bell on whatever you have in
  `drawingMarks`.

- **`extend` on a channel**: both sides go on, the way a line does.

- **`theme` for a shape that draws itself.** `render` is told the colours and
  fonts of the chart. Give them to a drawing of ours and it stands on their ground
  in a picture of your own, too.

- **`drawingUp` and `drawingDown`** in the theme: the green and red of a target, a
  stop and a measured move, for a chart whose candles have other colours.

- **`localization.drawingWords`** for the words in a drawing. Prices in drawings go
  through `localization.priceFormatter` now, like those on the axis.

### Changed

- **The look.** Lines have an edge that keeps them apart from the candles, shading
  is behind them, prices stand on the axis and texts on a ground of their own. A new
  drawing has a colour by its kind: lines, channels, levels, patterns, notes. Handles
  have the colour of their drawing, so the theme's `selection` and
  `drawingHandle` are not used any more. On a phone or a tablet they are larger.
  The name of a level stays in the plot when its line ends at the edge.

- **A drawing that is being made is not one of your `drawings` yet.**
  `onDrawingsChange` used to tell of it with the first press and again for every
  move. It tells once now, when it is finished.

- **The magnet reaches 16 pixels.** It took every point to a price of its bar
  before, however far away the pointer was.

- **Escape** puts the tool away after it has dropped the points, and calls
  `preventDefault` only when it did something.

- **Level 0 of a new Fibonacci retracement is where the move ended**, and the first
  point of new Elliott waves has no number. Drawings you have keep theirs.

- **A measurement goes away** when nobody has it selected any more.

- A page with a chart takes about 62 kB with brotli. It was 51 kB.

### Fixed

- A click with a tool of two points left a drawing without a size.
- A solid horizontal line was drawn dashed.
- An angle to the left was measured the long way round.
- Prices below a cent were written as 0.00.
- The brush followed the magnet from price to price.
- A drawing kept its height in money while it was moved, and not its shape, on a
  logarithmic axis.
- A finger that pulled a drawing open scrolled the page.

## 3.0.0

The chart and React are two packages now, and Svelte, Solid, Vue and Angular have
one each.
There is an [upgrade guide](docs/UPGRADE-3.0.md).

### Added

- **`createChart(element, options)`.** A chart in plain TypeScript, without a
  framework and without canvases to set up. `setOptions` changes any part of it at
  any time and `destroy` takes it off the page. `createDepthChart` works the same.

- **[`@pairlens/fast-financial-charts-react`](packages/react)** for React 19.
  Components inside the chart can ask it: `useChart`, `useChartState`, which
  renders when the part you select has changed, and `useChartHud`.

- **[`@pairlens/fast-financial-charts-svelte`](packages/svelte)** for Svelte 5,
  with runes and snippets. `bind:chart`, `bind:drawings`, `bind:indicators`,
  `bind:viewport` and `bind:activeTool` go both ways.

- **[`@pairlens/fast-financial-charts-solid`](packages/solid)** for Solid 2, with
  signals and stores. It renders on a server too.

- **[`@pairlens/fast-financial-charts-vue`](packages/vue)** for Vue 3.5, with
  `v-model` for drawings, indicators, viewport and tool, slots for what lies on
  top, and `useChart`, `useChartState` and `useChartHud`.

- **[`@pairlens/fast-financial-charts-angular`](packages/angular)** for Angular 21
  and newer: standalone components with signal inputs and two-way bindings,
  templates for what lies on top, and `injectChart`, `injectChartState` and
  `injectChartHud`. With or without zone.js, and with hydration.

- **`chart.state` and `chart.hud`** can be asked and listened to: what the chart
  shows, and what is under the pointer. `chart.sync` takes all the options of a
  component after every render and changes only what is new in them. That is what
  a wrapper for another framework needs, and the API guide has one for custom
  elements in 30 lines.

- **A worker file of your own.** `performance.indicatorWorker` takes a function
  that starts the worker, and `@pairlens/fast-financial-charts/worker` is what that
  file imports. For builders that do not look for workers in packages, the Angular
  CLI for one.

- **`transformBarsForChartType`** gives you the bricks, lines and columns that
  Renko, line break, kagi and point and figure charts are drawn from.

- **`onIndicatorsChange`** tells which indicators there are when an agent or a
  command has changed them.

### Changed

- **A fifth less to load.** A page with a chart takes 203 kB of JavaScript, 51 kB
  with brotli. It was 251 kB, and 257 kB with React. The formulas of the 91
  indicators come with the worker that computes them, and the schemas of the 53
  tools for agents with `/mcp`.

- **Options do what they say.** A changed `indicators`, `drawings`, `viewport` or
  `activeTool` is shown. In 2.x three of them were ignored unless `controlled` was
  on. The callbacks tell what the chart or its user changed, and not what the host
  has just set.

- **An answer that comes late does not pull the chart back.** An app that keeps
  the drawings hands them back a moment after it was told. While somebody drags,
  that is an older state, and the chart knows it.

- **`onViewportChange` and `onVisibleTimeRangeChange` tell of a window that is
  another one.** They used to repeat themselves with every new list of bars.

- **Only what is different reaches the chart.** Options are compared with the ones
  before, bars by their array and the small ones by what is in them. A render of
  the page that changes nothing costs the chart nothing, also with lists and
  objects written in place.

- **ES modules only.** Node 20.19 and newer can `require()` them.

### Removed

- The entry points `/react`, `/react/financial-chart`, `/react/depth-chart` and
  `/financial-chart`.
- `ChartEngine` and `DepthChartEngine` as something to make yourself. `createChart`
  and `createDepthChart` do it.
- `controlled`, `<FastFinancialChartCanvas>`, `useFastChartController`,
  `useFastChartMcp`, `useFastChartTheme` and `useFastChartDrawings`.
- `renderIndicatorPaneHeader`, and `supportsIncremental` and `backend` of
  `IndicatorDefinition`. None of them did anything.

## 2.4.0

### Added

- **Drawings reach into the time to come.** The empty space right of the last
  candle used to count as the last candle, so a trend line or a target could not
  end next week. Now it has times of its own: drawings can be placed and dragged
  there, the axis labels it, the crosshair reads it, and `coordinateToTime` and
  `timeToCoordinate` know it. For a market with sessions the times follow the
  last seven days, so the bar after Friday's close is Monday's open.

- **Pan past the last candle,** up to the point where two bars are left in view.
  Dragging there used to squeeze the window, which zoomed in. `rightOffset` is
  where the chart rests, and `fixRightEdge` keeps it there.

- **Agents can read what happened.** `subscribeEvents` kept a list that nothing
  read. Now the chart writes those events down and the new tool `getEvents` tells
  what came in since the last call: every press on its own, everything else once
  per kind with its latest payload and how often it happened. That makes 53 tools.

- **`redraw()` draws the chart again, now.** For a primitive whose own data
  changed, which until now took a made-up tick, and right before its canvases are
  copied.

- **`getPaneLayout()` says how high things are:** `mainHeight` for the chart with
  its axes and `indicatorHeight` for all panes below it.

### Changed

- **New bars no longer pull the chart back.** Whoever looks at the past stays
  there when a candle opens. With the last bar on screen the chart moves along by
  one bar, from wherever it is.

- **A moment is in the bar that holds it.** An anchor of 13:25 is on the 13:00
  candle of an hourly chart. Drawings from a finer timeframe and markers between
  two bars were drawn one candle late. Markers before the first loaded bar are
  not piled up on it anymore.

- **A drawing keeps its shape when it is moved over a weekend.** Every anchor
  moves by the same number of bars, not of hours.

- **`behindGrid` and `behindSeries` are behind the candles.** Both layers were
  drawn over them, so a heatmap covered the candles it was meant to be the ground
  of. Use `afterSeries` for something that belongs on top.

- **All charts of a page share one worker.** Each used to start its own, so ten
  charts loaded the same code ten times. Now they take one thread and about a
  quarter less memory. It goes a second after the last chart.

- **Pivot Points show every day its own levels,** over its own bars. The levels of
  the last day used to run across the whole chart, also over days that never
  traded near them. Where a bar is a day or more, the ones of the last bar on
  screen go across.

- **The engine is made of parts.** One file of 4,100 lines is now a conductor with
  parts for places, motion, drawings, input and painting, and `ChartEngine` has the
  same methods as before, plus `updatePane`. A test plays the same pointer, touch,
  wheel and key gestures without a browser. See
  [Architecture](docs/API.md#architecture).

### Fixed

- **Axis renderers of a primitive draw on their axis.** Their 0, 0 was the corner
  of the chart, and nothing told them where the axis starts.

- **Custom series stand under the right candles.** They were cut by position and
  not by time, so a series with a gap or a shorter history was drawn at the wrong
  place, and `coords.timeToX` answered `null` for every time. Bars after the last
  candle are drawn too, for a forecast.

- **A drag is no click.** Letting go after moving the chart sent `click`, and two
  quick drags could count as a double click.

- **A baseline chart without a `baselineConfig` is not empty.** Its base is the
  middle of the plot until you set `baseValue`.

- **Dragging past the first bar no longer zooms in.** The window got narrower the
  further you pulled. Now the chart stops there, at the same zoom.

- **A double click that ends a polyline leaves the chart where it is.** It also
  counted as the one that jumps to the latest bar.

- **A drawing of many points survives a look at the axes.** Stretching the price or
  the time axis between two clicks left it unfinished on the chart.

- **Cmd and Ctrl with L, H or F belong to the browser.** Opening its search also
  reset the price axis, and its address bar locked the selected drawing.

- **The price axis can be stretched with a magnet crosshair.** It did not move,
  because the pointer counted as being on the close of the last bar.

- **Undo works after Escape.** Escape in the middle of a drawing of many points
  stopped the history, so what was changed next could not be undone.

- **What a host changes in `onSnapshot` is drawn.** It was forgotten until something
  else moved.

### Deprecated

- **`supportsIncremental` and `backend` of an indicator definition.** Nothing ever
  read them. Both are optional now, so leave them out.

## 2.3.0

### Added

- **`priceToY` for indicator presenters.** The scale the candles are drawn on.
  A custom overlay that uses it stays on the candles on every scale.
  Code that calls a presenter itself, without a chart, may leave it out and gets
  the scale it always had, but TypeScript asks for it.

- **`forEachOnScreen` and `rangeOfValues`** in `/indicators`, for presenters of
  your own: the values on screen and where they stand, and the range of a pane.

- **More of the look is yours.** A face and a size for words and dates
  (`fontFamilyLabel`, `fontSizeLabel`), the text on filled price tags
  (`axisLabelText`) with their height and corners (`layout.labelHeight`,
  `layout.labelRadius`), no names on indicators (`layout.indicatorTitles`), panes
  that take more room the more there are (`layout.indicatorPanes: 'grow'`),
  SuperTrend and Parabolic SAR in one colour (`indicator.supertrend.up: 'line'`)
  and the title of a price line as a tag (`titleChip`). A chart that sets none of
  them looks as before.

### Changed

- **Long histories cost no more than short ones.** Measured in Chromium without
  a graphics card, as the time the page is busy: ticks on 20,000 bars with six
  indicators 979 to 216 ms of every second, quotes on the same chart 481 to 112,
  a pan step over 100,000 bars 66 to 13 ms.

  - Only the bars on screen are drawn, and overlays and panes go through the
    values on screen only.
  - A tick rewrites its own bar for every chart type but Renko, line break, Kagi
    and point and figure. It did so for some of them, and only while the price
    stayed inside the visible range on a linear or logarithmic scale.
  - A tick, a quote or a new indicator value draws the layers it is on and not
    the whole chart.
  - The indicator worker is sent the bars that changed and answers with the
    values that changed. Every indicator used to be sent all bars, and send back
    all values, about eleven times a second.

- **40 kB less code** for all entry points together, and nothing of the API gone.

- **Keyboard shortcuts go to one chart,** the one the pointer was on last. With
  several charts on a page, undo and delete worked in all of them at once.

- **A tick never changes a bar you passed in.** The chart replaces the last bar
  in its own list.

- **The controller of `onReady` is the one of the `ref`.** It keeps working when
  React opens the chart a second time (StrictMode).

- **One price scale for everything on the plot.** Candles, overlays, drawings,
  labels, the crosshair, hit tests and `priceToCoordinate` each worked out for
  themselves where a price is, and agreed only on a plain linear axis. They read
  it from one place now.

- **Coordinates are no longer cut off at the plot.** `priceToCoordinate` and
  `coords.priceToY` answer below 0 or past the height for a price that is out of
  view. They answered the edge, so an overlay of your own could not tell.

- **`coords.yToPrice` returns a price** on a percentage or indexed scale. It
  returned the percentage.

- **No price and no grid line along the top and the bottom.** Half of the first
  price was cut off, and the lines doubled the border.

- **`gridColumns: 0` means none.** The vertical lines were drawn all the same.

- **The background is `theme.background`.** The chart painted a glow in the
  selection colour and a dark edge over it, and with the default theme that
  turned the whole plot blue.

### Fixed

- **Overlay indicators sit on the candles.** All 17 overlay presenters fitted a
  scale of their own to the visible bars. With `scaleMargins`, a logarithmic or
  inverted axis, or after dragging the price axis, a moving average was drawn
  somewhere else than the price it averages.

- **Drawings follow the scale.** On a percentage or indexed scale they were
  drawn against raw prices, which put them at the edge of the plot.

- **A line keeps its angle when an anchor is out of view.** Anchors above, below
  or before the loaded history were moved to the edge, and the line bent.

- **Lines out of range are not drawn along the edge.** That holds for the last
  close, bid and ask, and `priceLines`. The last close and the quotes keep their
  label at the edge they left through.

- **Labels of `priceLines` are visible.** The axis was painted over them.

- **Compared series.** The axis, the last close and the overlays use the scale
  the lines are drawn on (they mixed prices with an index). A series with a
  shorter history lines up by time; it was cut by position and could vanish.
  `scaleMargins`, `inverted` and a logarithmic scale apply here too.

- **An inverted axis can be dragged,** and highLow and column charts show their
  bars on it. The drag collapsed the range to nothing.

- **Dragging a logarithmic axis never reaches zero,** and a range dragged on one
  kind of scale is dropped when the scale changes.

- **Very small prices.** Below about 0.0000000001 the range counted as empty and
  the chart was flat. A price that never moved is in the middle of the plot.

- **The crosshair's price label uses `pricePrecision`,** and its dot is on the
  bar on a percentage scale.

- **`behindGrid` primitives are drawn.** The labels erased them.

- **Indicators keep up with a fast feed.** Every tick put the calculation off by
  another 90 ms, so with more than eleven a second it never came. Each indicator
  runs by itself now, and a slow one of yours no longer holds up the others.

- **Indicators do not blink.** The old line stays until new settings are
  computed, and one failed calculation does not remove it.

- **A tick after a gap opens the bar of its own time.** After half an hour
  without a connection, thirty bars came one after another, each with the price
  of now. Monthly bars end with the month, not after 30 days.

- **No more dropped frames at 60 Hz.** With `maxFps: 60` a screen at 60 Hz
  showed about two of every three.

- **Closed charts give their WebGL context back.** Browsers hold about 16. After
  that many charts had been opened, one still on screen went black.

- **Dragging goes on outside the chart** until the button is released. A chart
  that was held still before letting go stays there instead of flying off, and
  the throw is as fast on a 120 Hz screen as on one at 60.

- **The crosshair is under the pointer after the page has scrolled.**

- **One faulty indicator, drawing, primitive or custom series no longer stops
  the chart.** The rest is drawn, and the console names it once.

- **`onSnapshot` is called.** The React component swallowed it. The last change
  of a burst arrives too.

- **`scrollToPosition` with animation takes its 300 ms.** It was there after a
  few frames.

- **Every CSS colour works, for candles, lines, volume, the crosshair, the last
  price and bands:** `#rgb`, `rgb()`, names, `oklch()`. They came out black or
  not at all.

- **Bitcoin keeps its cents.** Prices went to the graphics card with seven
  digits, so with a plot a few dollars high a candle could stand a few pixels
  off its price.

- **The bars of the Volume pane stand under their candles.** With `rightOffset`,
  or zoomed to a part of a bar, they were spread over the whole width.

- **A tick is not lost while you pan.** The last candle could stay a tick behind
  until the next one.

- **Heikin-Ashi fits on the plot.** The scale was fitted to the bars it is made
  from, and an average can be outside of them.

- **The chart does not blink while its box is resized.** It was empty for a frame
  at every step.

- **An empty `series` clears the chart.** The last picture stayed.

- **A cancelled touch does not break the next pinch,** and the right button no
  longer counts as a click.

## 2.2.1

### Fixed

- **All 52 MCP tools run.** The twelve for panes, series primitives and custom
  series (`addPane`, `updatePane`, `swapPanes`, `removePane`, `getPaneLayout`,
  `addPrimitive`, `removePrimitive`, `listPrimitives`, `addCustomSeries`,
  `updateCustomSeriesData`, `removeCustomSeries`, `listCustomSeries`) were in
  the schema, and `execute()` threw "Unsupported MCP tool" for them.

- **A logarithmic scale uses its height over a wide range of prices.** Its
  padding and `scaleMargins` were a share of the prices, so from about 20 times
  between the lowest and the highest price the scale ended near zero and
  squeezed the series against the top.

- **The indicator list has all 91.** The Chaikin Oscillator was built in and
  missing from `INDICATORS.md` and the count.

## 2.2.0

### Changed

- **Zoom and pan are continuous and calibrated against TradingView.** The
  viewport's `startIndex` and `endIndex` are fractional now. Every gesture is
  anchored, so the bar under the cursor (or between the fingers) keeps its x,
  and zoom steps are symmetric in log space, so eight notches in and eight out
  land on the same view. Drag pan and its inertia move by fractional bars, so
  the chart follows the pointer pixel for pixel instead of snapping a bar at a
  time. Consumers that index `bars[viewport.endIndex]` must round first; the
  new `visibleBarRange`, `getVisibleBars`, `isIndexVisible` and
  `barIndexAtRatio` helpers do it right.

- **Wheel zoom is proportional to the delta.** A mouse notch (delta 100) is a
  10% step; a trackpad tick of 3 is 0.3%. The step used to be a fixed 12% per
  event, and a two-finger flick is thirty events, so on a Mac every flick
  landed on the minimum span or the whole history.

- **Wheel zoom glides.** Each event moves a target and a `requestAnimationFrame`
  loop eases the span toward it (90 ms for notches, 40 ms for a trackpad
  stream), so a burst of notches compounds into one motion instead of five
  jumps. `handleScale.smoothWheel: false` restores per-event snapping.

- **`viewportMinBars` defaults to 5, down from 20**, and gestures respect
  `timeScale.minBarSpacing` (default 0.5 px) and `maxBarSpacing` (default half
  the plot width).

### Fixed

- **A trackpad pinch zooms the time axis, not the price axis.** Browsers
  deliver a pinch as a Ctrl + wheel event, and Ctrl + wheel used to scale the
  price range by 8% per event: forty events of pinch blew the price axis up
  21× and left autoscale off. Price-axis wheel zoom now lives over the axis
  gutter and on Alt/Option (or Cmd) + wheel, anchored at the price under the
  cursor and bounded so the range can neither collapse nor run away.

- **A horizontal two-finger swipe pans.** A pure horizontal delta has
  `deltaY === 0`, which the old handler read as "zoom in". Shift + wheel pans
  as well.

- **Firefox wheel deltas (line mode) are scaled to pixels**, so one notch is one
  step there too.

- **Pinch zooms about the fingers** and a two-finger drag pans, instead of
  scaling about the centre of the viewport.

### Added

- **Drag on the time axis to zoom**, anchored at the right edge, and
  **double-click the time axis** to reset to `defaultViewport`. Both honour
  `handleScale.axisPressedMouseMove` and `axisDoubleClickReset`.

## 2.1.0

### Fixed

- **Replacing a short series with a long one no longer strands the viewport at
  the right edge.** `setSeries` kept a right-anchored window in place by
  shifting both viewport indices by the bar-count delta. That is only right
  while the window lies inside the data. A window WIDER than its series is also
  right-anchored: two bars under the default 200-bar preset with `rightOffset`
  20 gives `[0, 21]`, and replacing that series with 302 bars shifted the window
  to `[300, 321]`, so the chart drew one candle against empty space until the
  user hit Fit Content or Scroll to latest.

  The viewport is now re-anchored instead of shifted. A window that covered the
  whole old series keeps covering the whole new one; a window that lay inside
  its data keeps its span at the new right edge, which is what the shift already
  did; and a window whose end overshot the old right edge (a `rightOffset`
  change landing between the last clamp and the replacement) comes back onto the
  data instead of hanging past it.

## 2.0.0

Packaging release. The library API is unchanged; what the package *resolves to*
is not.

### Breaking

- **The package now ships prebuilt JavaScript instead of TypeScript source.**
  Every entry point previously resolved to a `.ts`/`.tsx` file, which meant
  `npm i` followed by `import` failed on Next.js, on webpack without a TS
  loader, and on any Node runtime. Entry points now resolve to compiled ESM
  (`dist/esm`) and CommonJS (`dist/cjs`) with `.d.ts` declarations beside both.
- `src/` is no longer published. Deep imports into `src/...` were never part of
  the `exports` map, but anyone reaching past it will need to move to a public
  subpath export.
- Consumers that added this package to a bundler's transpile allowlist (for
  example Next.js `transpilePackages`) can drop that entry. Leaving it in place
  is harmless.

### Added

- `main`, `module`, and `types` fields alongside the `exports` map, plus
  `typesVersions`, so the package resolves correctly under `bundler`, `node16`,
  and legacy `node10` resolution. Verified with
  [`are-the-types-wrong`](https://arethetypeswrong.github.io) — all eleven
  subpaths green in all four modes.
- `engines.node: >=18`.
- Source maps with inlined TypeScript sources for the ESM build. The CommonJS
  build ships none: it is transpiled from the emitted ESM, so its map could only
  point at intermediate output.
- `@types/react` declared as an optional peer dependency. The shipped
  declarations reference it for the React component's prop types, including from
  the `/types` entry.
- `scripts/build.mjs`: emits the dual dist, rewrites every relative specifier to
  an explicit `./x.js`, and fails the build if a specifier cannot be resolved on
  disk. Wired to `prepack`, so a publish can never ship a stale or missing
  `dist`.
- `scripts/smoke-test.mjs` (`bun run smoke`): packs the tarball, installs it
  into a throwaway project, and asserts that all eleven subpaths import under
  Node ESM, require under CommonJS, bundle for the browser with no TypeScript
  loader configured, and typecheck under both `bundler` and `node16` resolution
  (the first with `skipLibCheck` off).
- `bun run lint:package`: `publint --strict` plus `are-the-types-wrong`.
- CI and the publish workflow now run the build, the package lint, and the
  consumer smoke test.

### Fixed

- The indicator Web Worker is now code-split into its own chunk by webpack,
  Turbopack, and Vite with no configuration. It previously pointed at
  `./indicator.worker.ts`, a path those bundlers could not compile without a
  TypeScript loader.
- `createIndicatorWorkerClient` no longer throws when the worker's module URL
  cannot be resolved (notably under CommonJS, which has no `import.meta.url`).
  It falls back to inline indicator compute, which was already the behaviour for
  every other worker failure mode.

## 1.5.3 and earlier

See the [release history](https://github.com/Pairlens/fast-financial-charts/releases).
