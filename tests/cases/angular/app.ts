import {
  Component,
  computed,
  effect,
  signal,
  viewChild,
} from '@angular/core'
import {
  DepthChart,
  FastFinancialChart,
  injectChartState,
} from '@pairlens/fast-financial-charts-angular'
import type { ChartViewport } from '@pairlens/fast-financial-charts'

import {
  barAt,
  depthAt,
  firstBars,
  firstDrawings,
  firstIndicators,
} from '../shared'

// Every template in here says when it is gone through.
let renders = 0
const count = (): string => {
  renders += 1
  return ''
}

@Component({
  selector: 'app-tool',
  template: '<p data-testid="tool">{{ count() }}{{ tool() ?? "none" }}</p>',
})
export class Tool {
  protected readonly count = count
  private readonly state = injectChartState()
  protected readonly tool = computed(() => this.state()?.activeTool)
}

@Component({
  selector: 'app-root',
  imports: [DepthChart, FastFinancialChart, Tool],
  template: `
    <h1>Round {{ round() }}{{ count() }}</h1>
    @if (isShown()) {
      <fast-financial-chart
        style="height: 400px"
        timeframe="1h"
        [series]="series()"
        [theme]="{ background: '#101010' }"
        [performance]="performance"
        [(drawings)]="drawings"
        [(indicators)]="indicators"
        [(viewport)]="viewport"
        (ready)="log.push('ready')"
      >
        <app-tool />
      </fast-financial-chart>
    }
    <fast-financial-depth-chart style="height: 120px" [data]="depth()" />
  `,
})
export class App {
  protected readonly count = count
  protected readonly log: Array<string> = []
  protected readonly bars = signal(firstBars())
  protected readonly series = computed(() => [{ id: 'A', bars: this.bars() }])
  protected readonly drawings = signal(firstDrawings())
  protected readonly indicators = signal(firstIndicators())
  protected readonly viewport = signal<ChartViewport | undefined>(undefined)
  protected readonly round = signal(0)
  protected readonly isShown = signal(true)
  protected readonly price = signal(100)
  protected readonly depth = computed(() => depthAt(this.price()))
  protected readonly performance = {
    indicatorWorker: () =>
      new Worker(new URL('./charts.worker', import.meta.url), {
        type: 'module',
      }),
  }
  private readonly view = viewChild(FastFinancialChart)

  constructor() {
    effect((onCleanup) => {
      if (!this.view()?.chart()) return
      this.log.push('effect with a chart')
      onCleanup(() => this.log.push('gone'))
    })

    if (typeof window === 'undefined') return
    window.page = {
      chart: () => this.view()?.chart(),
      log: this.log,
      addBar: () =>
        this.bars.update((before) => [...before, barAt(before.length)]),
      paint: (color) =>
        this.drawings.update((before) =>
          before.map((one) => ({ ...one, color })),
        ),
      drawings: () => this.drawings(),
      viewport: () => this.viewport(),
      look: (next) => this.viewport.set(next),
      again: () => this.round.update((before) => before + 1),
      show: (is) => this.isShown.set(is),
      moveBook: (next) => this.price.set(next),
      renders: () => renders,
    }
  }
}
