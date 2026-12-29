import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  NgZone,
  afterNextRender,
  afterRenderEffect,
  computed,
  contentChild,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { createChart } from '@pairlens/fast-financial-charts'
import type { ElementRef, WritableSignal } from '@angular/core'
import type {
  BaselineConfig,
  Chart,
  ChartContextMenuPayload,
  ChartEvent,
  ChartHudPayload,
  ChartOptions,
  ChartPluginConfig,
  ChartSeriesInput,
  ChartThemeInput,
  ChartType,
  ChartViewport,
  ChartViewportPreset,
  CompareMode,
  CrosshairConfig,
  CustomSeriesInput,
  DrawingObject,
  DrawingStyleDefaults,
  DrawingToolType,
  HistogramConfig,
  IndicatorInstanceInput,
  InteractionConfig,
  LocaleConfig,
  MouseEventParams,
  PaneInput,
  PerformanceConfig,
  PriceScaleConfig,
  PriceScaleMode,
  SizeChangePayload,
  TimeScaleConfig,
  Timeframe,
  VisibleTimeRangeChangePayload,
  WatermarkConfig,
} from '@pairlens/fast-financial-charts'

import { AROUND } from './inject-chart'
import { ContextMenu, Hud, TopBar } from './overlays'
import { ChartContextMenu, ChartHud, ChartTopBar } from './templates'

/** Every option of the chart. `onSnapshot` is `injectChartState` here. */
type Options = Required<Omit<ChartOptions, 'onSnapshot'>>

/** Holds the chart, and takes it off the page with the component. */
const ownChart = (): WritableSignal<Chart | undefined> => {
  const chart = signal<Chart | undefined>(undefined)
  inject(DestroyRef).onDestroy(() => {
    chart()?.destroy()
    chart.set(undefined)
  })
  return chart
}

/**
 * A chart that fills its element: give that a height.
 *
 * ```html
 * <fast-financial-chart class="chart" [series]="series()" timeframe="1h" [(drawings)]="drawings" />
 * ```
 */
@Component({
  selector: 'fast-financial-chart',
  imports: [ContextMenu, Hud, TopBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: AROUND, useFactory: () => inject(FastFinancialChart).chart },
  ],
  template: `
    <div class="plot">
      <div #host class="host"></div>
      @if (chart()) {
        @if (topBar(); as topBar) {
          <ffc-top-bar [template]="topBar.template" />
        }
        @if (hud(); as hud) {
          <ffc-hud [template]="hud.template" />
        }
        @if (contextMenu(); as contextMenu) {
          <ffc-context-menu
            [template]="contextMenu.template"
            [theme]="theme()"
          />
        }
        <ng-content />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .plot {
      position: relative;
    }
    .plot,
    .host {
      width: 100%;
      height: 100%;
    }
  `,
})
export class FastFinancialChart {
  // First of all, so that the chart is gone before what listens to it.
  private readonly made = ownChart()

  /** The first one gives the chart its time axis, the others are compared. */
  readonly series = input.required<Array<ChartSeriesInput>>()
  readonly timeframe = input.required<Timeframe>()
  readonly chartType = input<ChartType>()
  readonly compareMode = input<CompareMode>()
  readonly priceScaleMode = input<PriceScaleMode>()
  /** Its `mode` wins over `priceScaleMode`. */
  readonly priceScale = input<PriceScaleConfig>()
  readonly timeScale = input<TimeScaleConfig>()
  readonly baselineConfig = input<BaselineConfig>()
  readonly histogramConfig = input<HistogramConfig>()
  readonly watermark = input<WatermarkConfig>()
  readonly crosshairConfig = input<CrosshairConfig>()
  readonly localization = input<LocaleConfig>()
  /** Last-used style per tool, applied to newly created drawings. */
  readonly drawingMarks = input<ChartOptions['drawingMarks']>()
  readonly drawingStyleDefaults = input<DrawingStyleDefaults>()
  /** What a chart opens with that was not given a `viewport`. */
  readonly defaultViewport = input<ChartViewportPreset>()
  readonly theme = input<ChartThemeInput>()
  readonly performance = input<Partial<PerformanceConfig>>()
  readonly interaction = input<Partial<InteractionConfig>>()
  /** Read once, when the chart is made. */
  readonly plugins = input<ChartPluginConfig>()
  /** Panes below the chart, next to those the indicators bring. */
  readonly panes = input<Array<PaneInput>>()
  /** Series drawn by a definition of your own, see `plugins`. */
  readonly customSeries = input<Array<CustomSeriesInput>>()
  readonly snapshotThrottleMs = input<number>()

  // What people and agents change on the chart, both ways.
  readonly indicators = model<Array<IndicatorInstanceInput>>([])
  readonly drawings = model<Array<DrawingObject>>([])
  readonly activeTool = model<DrawingToolType | null>(null)
  /** The bars on screen. */
  readonly viewport = model<ChartViewport | undefined>(undefined)

  /** The chart is there. `chart` has it from then on. */
  readonly ready = output<Chart>()
  /** Everything the chart tells, why the drawings changed included. */
  readonly chartEvent = output<ChartEvent>()
  readonly chartClick = output<MouseEventParams>()
  readonly chartDblClick = output<MouseEventParams>()
  readonly chartContextMenu = output<ChartContextMenuPayload>()
  /** A text was placed or double-clicked: ask for its words. */
  readonly requestTextInput = output<{ id: string; text: string }>()
  readonly crosshairMove = output<MouseEventParams>()
  /** With every move of the pointer. `injectChartHud` has it once per frame. */
  readonly hudUpdate = output<ChartHudPayload>()
  readonly visibleTimeRangeChange = output<VisibleTimeRangeChangePayload>()
  readonly sizeChange = output<SizeChangePayload>()

  /** The chart itself, for prices as they come in and all it can be asked. */
  readonly chart = this.made.asReadonly()

  protected readonly hud = contentChild(ChartHud)
  protected readonly topBar = contentChild(ChartTopBar)
  protected readonly contextMenu = contentChild(ChartContextMenu)
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host')

  private readonly options = computed<ChartOptions>(
    () =>
      ({
        ...this.callbacks,
        series: this.series(),
        timeframe: this.timeframe(),
        chartType: this.chartType(),
        compareMode: this.compareMode(),
        priceScaleMode: this.priceScaleMode(),
        priceScale: this.priceScale(),
        timeScale: this.timeScale(),
        baselineConfig: this.baselineConfig(),
        histogramConfig: this.histogramConfig(),
        watermark: this.watermark(),
        crosshairConfig: this.crosshairConfig(),
        localization: this.localization(),
        drawingMarks: this.drawingMarks(),
        drawingStyleDefaults: this.drawingStyleDefaults(),
        defaultViewport: this.defaultViewport(),
        theme: this.theme(),
        performance: this.performance(),
        interaction: this.interaction(),
        plugins: this.plugins(),
        panes: this.panes(),
        customSeries: this.customSeries(),
        snapshotThrottleMs: this.snapshotThrottleMs(),
        indicators: this.indicators(),
        drawings: this.drawings(),
        activeTool: this.activeTool(),
        viewport: this.viewport(),
      }) satisfies Record<keyof Options, unknown>,
  )

  private readonly callbacks

  constructor() {
    const zone = inject(NgZone)
    // The chart lives outside of zone.js, where there still is one: a pointer
    // that moves must not have the whole app looked at. What somebody does on
    // purpose is told inside.
    const inside =
      <Said extends Array<unknown>>(tell: (...said: Said) => void) =>
      (...said: Said): void =>
        zone.run(() => tell(...said))

    this.callbacks = {
      onDrawingsChange: inside((next) => this.drawings.set(next)),
      onIndicatorsChange: inside((next) => this.indicators.set(next)),
      onActiveToolChange: inside((tool) => this.activeTool.set(tool)),
      onClick: inside((at) => this.chartClick.emit(at)),
      onDblClick: inside((at) => this.chartDblClick.emit(at)),
      onContextMenu: inside((at) => this.chartContextMenu.emit(at)),
      onRequestTextInput: inside((id, text) =>
        this.requestTextInput.emit({ id, text }),
      ),
      onViewportChange: (next) => this.viewport.set(next),
      onEvent: (event) => this.chartEvent.emit(event),
      onHudUpdate: (hud) => this.hudUpdate.emit(hud),
      onCrosshairMove: (at) => this.crosshairMove.emit(at),
      onVisibleTimeRangeChange: (range) =>
        this.visibleTimeRangeChange.emit(range),
      onSizeChange: (size) => this.sizeChange.emit(size),
    } satisfies Partial<Options>

    // These run in the browser only.
    afterNextRender({
      write: () => {
        const { nativeElement } = this.host()
        const chart = zone.runOutsideAngular(() =>
          createChart(nativeElement, this.options()),
        )
        this.made.set(chart)
        inside(() => this.ready.emit(chart))()
      },
    })
    // The chart finds out by itself what is new in them.
    afterRenderEffect({
      write: () => {
        const options = this.options()
        const chart = this.made()
        untracked(() => zone.runOutsideAngular(() => chart?.sync(options)))
      },
    })
  }
}
