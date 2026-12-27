import {
  Component,
  computed,
  effect,
  signal,
  viewChild,
} from '@angular/core'
import {
  ChartContextMenu,
  ChartHud,
  FastFinancialChart,
} from '@pairlens/fast-financial-charts-angular'
import type {
  ChartType,
  DrawingObject,
  DrawingToolType,
  IndicatorInstanceInput,
} from '@pairlens/fast-financial-charts'

import { formatPrice, listenToTrades, loadBars } from '../../shared/market'
import { Averages } from './averages'
import { Menu } from './menu'

const PAIR = 'BTC-USD'

/**
 * Angular only builds the workers of the app itself, so the one of the charts
 * is one line in here. Without it the page computes the indicators.
 */
const performance = {
  indicatorWorker: () =>
    new Worker(new URL('./chart.worker', import.meta.url), { type: 'module' }),
}

@Component({
  selector: 'app-root',
  imports: [Averages, ChartContextMenu, ChartHud, FastFinancialChart, Menu],
  template: `
    <main>
      <div class="toolbar">
        <h1>{{ pair }}</h1>
        <select
          #type
          aria-label="Chart type"
          (change)="chartType.set($any(type.value))"
        >
          <option value="candles">Candles</option>
          <option value="line">Line</option>
          <option value="area">Area</option>
        </select>
        <button
          [attr.aria-pressed]="hasAverage()"
          (click)="hasAverage.set(!hasAverage())"
        >
          Moving average
        </button>
        <button
          [attr.aria-pressed]="activeTool() === 'hline'"
          (click)="activeTool.set('hline')"
        >
          Draw a level
        </button>
        <button [disabled]="!drawings().length" (click)="drawings.set([])">
          Clear
        </button>
        <button (click)="isOpen.set(!isOpen())">
          {{ isOpen() ? 'Close' : 'Open' }}
        </button>
        <output>{{ drawings().length }} drawn</output>
      </div>

      @if (isOpen()) {
        <fast-financial-chart
          class="chart"
          timeframe="1h"
          [series]="series()"
          [chartType]="chartType()"
          [indicators]="indicators()"
          [interaction]="{ drawingToolMode: 'single-use' }"
          [performance]="performance"
          [(activeTool)]="activeTool"
          [(drawings)]="drawings"
        >
          <app-averages />

          <p *chartHud="let hud" class="prices" data-testid="prices">
            @if (hud.hoveredBar; as bar) {
              O {{ formatPrice(bar.open) }} C {{ formatPrice(bar.close) }}
            } @else {
              Move over the chart
            }
          </p>

          <app-menu *chartContextMenu="let at; close as close" (done)="close()" />
        </fast-financial-chart>
      }
    </main>
  `,
})
export class App {
  protected readonly pair = PAIR
  protected readonly formatPrice = formatPrice
  protected readonly performance = performance

  protected readonly bars = signal(loadBars())
  protected readonly isOpen = signal(true)
  protected readonly chartType = signal<ChartType>('candles')
  protected readonly hasAverage = signal(false)
  protected readonly activeTool = signal<DrawingToolType | null>(null)
  protected readonly drawings = signal<Array<DrawingObject>>([])

  protected readonly series = computed(() => [{ id: PAIR, bars: this.bars() }])
  protected readonly indicators = computed<Array<IndicatorInstanceInput>>(() =>
    this.hasAverage()
      ? [{ type: 'EMA', seriesId: PAIR, params: { period: 20 } }]
      : [],
  )

  private readonly view = viewChild(FastFinancialChart)

  constructor() {
    // Trades go straight to the chart: nothing on the page renders for a price.
    effect((onCleanup) => {
      const chart = this.view()?.chart()
      if (!chart) return
      const { close } = this.bars().at(-1)!
      onCleanup(listenToTrades(PAIR, close, chart.applyTick))
    })
  }
}
