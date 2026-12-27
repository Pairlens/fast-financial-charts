import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
} from '@angular/core'
import { createDepthChart } from '@pairlens/fast-financial-charts/depth-chart'
import type {
  DepthChartData,
  DepthChartHandle,
  DepthChartHoverInfo,
  DepthChartOptions,
  DepthChartThemeInput,
} from '@pairlens/fast-financial-charts/depth-chart'

/** The depth of an order book. It fills its element: give that a height. */
@Component({
  selector: 'fast-financial-depth-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: ':host { display: block }',
})
export class DepthChart {
  readonly data = input.required<DepthChartData>()
  readonly theme = input<DepthChartThemeInput>()
  /** The levels under the pointer. Null when it leaves. */
  readonly levelHover = output<DepthChartHoverInfo | null>()

  private readonly options = computed<DepthChartOptions>(() => ({
    data: this.data(),
    theme: this.theme(),
    onHover: (info) => this.levelHover.emit(info),
  }))

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const zone = inject(NgZone)
    let chart: DepthChartHandle | undefined
    inject(DestroyRef).onDestroy(() => chart?.destroy())
    afterNextRender({
      write: () => {
        chart = zone.runOutsideAngular(() =>
          createDepthChart(host, this.options()),
        )
      },
    })
    afterRenderEffect({ write: () => chart?.sync(this.options()) })
  }
}
