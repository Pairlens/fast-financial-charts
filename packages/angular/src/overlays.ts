import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core'
import { resolveTheme } from '@pairlens/fast-financial-charts/theme'
import type { ElementRef, TemplateRef } from '@angular/core'
import type {
  ChartContextMenuPayload,
  ChartThemeInput,
} from '@pairlens/fast-financial-charts'

import { injectChart, injectChartHud, injectChartState } from './inject-chart'
import type {
  ChartContextMenuContext,
  ChartHudContext,
  ChartTopBarContext,
} from './templates'

// Each of these listens by itself, so that a pointer that moves renders what
// follows it and not the component the chart is in.

@Component({
  selector: 'ffc-hud',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hud(); as hud) {
      <ng-container
        [ngTemplateOutlet]="template()"
        [ngTemplateOutletContext]="{ $implicit: hud }"
      />
    }
  `,
  styles: `
    :host {
      position: absolute;
      top: 8px;
      right: 82px;
      z-index: 40;
      pointer-events: none;
    }
  `,
})
export class Hud {
  readonly template = input.required<TemplateRef<ChartHudContext>>()
  protected readonly hud = injectChartHud()
}

@Component({
  selector: 'ffc-top-bar',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state(); as state) {
      <ng-container
        [ngTemplateOutlet]="template()"
        [ngTemplateOutletContext]="{ $implicit: state }"
      />
    }
  `,
  styles: `
    :host {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 40;
    }
  `,
})
export class TopBar {
  readonly template = input.required<TemplateRef<ChartTopBarContext>>()
  protected readonly state = injectChartState()
}

@Component({
  selector: 'ffc-context-menu',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (at(); as at) {
      <div
        #menu
        [style.left.px]="at.x"
        [style.top.px]="at.y"
        [style.z-index]="zIndex()"
      >
        <ng-container
          [ngTemplateOutlet]="template()"
          [ngTemplateOutletContext]="{ $implicit: at, close }"
        />
      </div>
    }
  `,
  styles: `
    div {
      position: absolute;
    }
  `,
})
export class ContextMenu {
  readonly template = input.required<TemplateRef<ChartContextMenuContext>>()
  readonly theme = input.required<ChartThemeInput | undefined>()

  protected readonly at = signal<ChartContextMenuPayload | null>(null)
  protected readonly zIndex = computed(() => resolveTheme(this.theme()).menuZ)
  protected readonly close = (): void => this.at.set(null)
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu')

  constructor() {
    const chart = injectChart()
    effect((onCleanup) => {
      const stop = chart()?.subscribe((event) => {
        if (event.type === 'contextmenu') this.at.set(event.payload)
      })
      if (stop) onCleanup(stop)
    })

    // Only listens to the page while something is open.
    effect((onCleanup) => {
      const menu = this.menu()?.nativeElement
      if (!menu) return
      const listening = new AbortController()
      const { signal } = listening
      onCleanup(() => listening.abort())
      const onPointerDown = (event: PointerEvent) => {
        if (!menu.contains(event.target as Node)) this.close()
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') this.close()
      }
      document.addEventListener('pointerdown', onPointerDown, { signal })
      document.addEventListener('keydown', onKeyDown, { signal })
    })
  }
}
