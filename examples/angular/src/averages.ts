import { Component } from '@angular/core'
import { injectChartState } from '@pairlens/fast-financial-charts-angular'

@Component({
  selector: 'app-averages',
  template: `
    <span class="prices" data-testid="averages">
      {{ chart()?.indicators?.length }} indicators
    </span>
  `,
  styles: `
    span {
      position: absolute;
      left: 8px;
      top: 8px;
    }
  `,
})
export class Averages {
  // Anything inside the chart can ask it things.
  protected readonly chart = injectChartState()
}
