import { Component, output } from '@angular/core'
import { injectChart } from '@pairlens/fast-financial-charts-angular'

@Component({
  selector: 'app-menu',
  template: `
    <div class="menu" role="menu">
      <button role="menuitem" (click)="showAll()">Show all bars</button>
      <button role="menuitem" (click)="done.emit()">Never mind</button>
    </div>
  `,
})
export class Menu {
  readonly done = output()
  private readonly chart = injectChart()

  protected showAll(): void {
    this.chart()?.fitContent()
    this.done.emit()
  }
}
