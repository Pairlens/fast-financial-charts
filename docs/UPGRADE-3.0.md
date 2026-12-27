# Upgrade from 2.x to 3.0

In 3.0 the chart and React are two packages, and Svelte, Solid, Vue and Angular have one each. For most React apps the upgrade is one more package and one other import.

## With React

```bash
npm i @pairlens/fast-financial-charts@3 @pairlens/fast-financial-charts-react@3
```

| 2.x | 3.0 |
| --- | --- |
| `from '@pairlens/fast-financial-charts/react'` | `from '@pairlens/fast-financial-charts-react'` |
| `from '@pairlens/fast-financial-charts/react/depth-chart'` | `from '@pairlens/fast-financial-charts-react'` |
| type `FastFinancialChartRef` | type `Chart`, from `@pairlens/fast-financial-charts` |
| `useFastChartController()` | `useRef<Chart>(null)`, or `useState` and `ref={setChart}` |
| `useFastChartMcp(ref)` | `createChartMcpAdapter(chart)` from `/mcp` |
| `useFastChartTheme(theme)` | `resolveTheme(theme)` from `/theme` |
| `useFastChartDrawings(ref)` | `useChart()` and `useChartState()` inside the chart |
| `<FastFinancialChartCanvas>` | `<FastFinancialChart>` without the `render…` props |
| `renderTopBar({ viewport, indicators, activeTool })` | `renderTopBar(state)` with the same three and everything else the chart shows |
| `renderContextMenu(payload)` | `renderContextMenu(payload, close)`: call `close` when something was chosen. The menu also closes by itself on Escape and with a press anywhere else |
| `controlled={{ … }}` | Leave it out, see below |

The ref has every method it had. `ref` is an ordinary prop now, so `forwardRef` is not needed around it.

## Without React

`ChartEngine` and the six canvases it wanted are not public any more. There is one function instead, which makes them:

```ts
import { createChart } from '@pairlens/fast-financial-charts'

const chart = createChart(element, options)
chart.setOptions({ chartType: 'line' }) // was engine.updateProps
chart.destroy() // was engine.dispose, and you removed the canvases
```

You had wrapped the chart for [Vue](../packages/vue), [Angular](../packages/angular), [Svelte](../packages/svelte) or [Solid](../packages/solid) yourself? There is a component for each now.

## `controlled` is gone

In 2.x a change of `indicators`, `drawings` or `viewport` was ignored after the first render, unless `controlled` said otherwise. Now a change is always shown, and a value that stays the same leaves alone what people do on the chart.

- **You had `controlled` on:** take it out. Everything goes on as before.
- **You had it off and pass a value that never changes:** nothing to do.
- **You had it off and pass a value that does change:** it is shown now. If you meant it only for the start, hold on to the first one.

`onIndicatorsChange` is new, next to `onDrawingsChange`, `onViewportChange` and `onActiveToolChange`. All four tell what the chart or its user changed, and never what you have just set. `onActiveToolChange` also tells of a tool that a command has picked, which it used to leave out.

An option that is set to `undefined` goes back to its default. It used to stay as it was.

## The rest

- **ES modules only.** `require()` works from Node 20.19 on, and bundlers do not notice. The files are in `dist` and not in `dist/esm`, in case you had reached into it.
- **`/financial-chart` is gone.** It had the same as the main entry point.
- **`renderIndicatorPaneHeader` is gone.** It was in the types and never did anything. For names of your own over the panes, look for the element with `data-chart-panes`.
- **`supportsIncremental` and `backend` are gone from `IndicatorDefinition`.** Nothing read them. Take them out of your own definitions.
- **`plugins` is read once**, when the chart is made. For an indicator that comes later: `chart.registerIndicatorDefinition()`.
- **The chart's element keeps your `style` and `className` and nothing else.** It used to get `position: relative` as well. The chart inside it is positioned by itself, so this only matters if you placed something of your own against it.
- **The chart is a stacking context of its own.** Nothing in it can cover what is over it on the page any more, whatever its `z-index`.
- **`@types/react` is not needed** to use the types of the chart.
- **React 19** was the minimum already, and still is.
